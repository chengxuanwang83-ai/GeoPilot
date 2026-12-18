import asyncio, sys, json, time, threading, queue
from pathlib import Path
from places import Places
from collections import deque
from engine import Engine, point, distance
from convert import bd09Towgs84
from feedback import Receiver
from device import Device, diagnostics


def parse(raw):
    raw = raw.lstrip("\ufeff").strip().rstrip(",")
    data = json.loads(raw if raw.startswith("[") else "[" + raw + "]")
    if not 1 <= len(data) <= 10000:
        raise ValueError("需要 1–10000 个坐标")
    result = []
    for p in data:
        w = bd09Towgs84({k: float(p[k]) for k in ("lng", "lat")})
        result.append(point([w["lat"], w["lng"]]))
    return result


def load_sample(path):
    try:
        pts = parse(path.read_text("utf-8-sig"))
        if len(pts) < 2:
            raise ValueError()
        return pts, "载入 HNroute"
    except (OSError, ValueError, KeyError, TypeError, OverflowError):
        import math

        return [
            [
                48.8583 + 0.00065 * math.sin(i * math.pi / 16),
                2.2945 + 0.0012 * math.cos(i * math.pi / 16),
            ]
            for i in range(32)
        ], "载入示例"


async def main():
    e = Engine()
    dev = Device()
    phone = Receiver()
    q = queue.Queue()

    def read():
        for line in sys.stdin:
            q.put(line)
        q.put(None)

    threading.Thread(target=read, daemon=True).start()
    sample, sample_name = load_sample(Path(__file__).with_name("HNroute.txt"))
    report = None
    check = None
    if sample[0] != sample[-1]:
        sample.append(sample[0])
    e.route(sample, 1)
    undo, redo = deque(maxlen=40), deque(maxlen=40)
    places = Places()
    lookup = found = None
    rev = notice = 0

    def remember():
        undo.append((e.points, e.laps))
        redo.clear()

    msg = ""
    last = emit = sent = manual = time.monotonic()

    def say(s):
        nonlocal notice, msg
        notice += 1
        msg = s

    def show():
        print(
            json.dumps(
                dict(
                    state=e.state,
                    speed=e.speed,
                    hz=e.hz,
                    pos=e.pos,
                    meters=e.meters,
                    elapsed=e.elapsed,
                    length=e.length,
                    total=e.total,
                    laps=e.laps,
                    points=e.points,
                    sampleName=sample_name,
                    report=report,
                    checking=check is not None,
                    rev=rev,
                    canUndo=bool(undo),
                    canRedo=bool(redo),
                    looking=lookup is not None,
                    found=found,
                    msg=msg,
                    notice=notice,
                    real=dev.active,
                    last=dev.last,
                    phone=phone.snapshot(),
                )
            ),
            flush=True,
        )

    try:
        while True:
            now = time.monotonic()
            prev = e.state
            force = False
            if lookup and lookup.done():
                try:
                    found = dict(id=request_id, rows=lookup.result())
                except Exception as exc:
                    found = dict(id=request_id, error=str(exc), rows=[])
                lookup = None
                force = True
            if check is not None and check.done():
                try:
                    report = check.result()
                except Exception as exc:
                    report = [["诊断异常", False, str(exc)]]
                check = None
                force = True
            try:
                if dev.active and dev.reader.at_eof():
                    raise ConnectionError("设备断开")
                if now - last > 2 or (e.state == "manual" and now - manual > 0.55):
                    if e.state == "running":
                        e.state = "paused"
                    if e.state == "manual":
                        e.state = "idle"
                e.step(max(0, now - last))
                last = now
                if prev != e.state and e.pos:
                    await dev.send(e.pos)
                if not q.empty():
                    line = q.get()
                    if line is None:
                        break
                    c = json.loads(line)
                    op = c["op"]
                    v = c.get("v")
                    force = True
                    if op in ("listen", "unlisten"):
                        try:
                            if op == "listen":
                                await phone.start(v)
                            else:
                                phone.stop()
                        except Exception as err:
                            say("回传未开启 " + str(err))
                    elif op == "connect":
                        if dev.active:
                            say("已经连接")
                            continue
                        e.route(e.points, e.laps)
                        try:
                            await asyncio.wait_for(dev.connect(), 55)
                        except Exception:
                            await dev.close()
                            dev = Device()
                            raise
                        e.pos = None
                        say("已连接 iPhone，尚未发送定位")
                    elif op == "disconnect":
                        e.state = "idle"
                        try:
                            await dev.close()
                        except Exception as cleanup_error:
                            say("清除未确认，请检查手机。" + str(cleanup_error))
                        else:
                            say("已切回虚拟设备")
                        finally:
                            dev = Device()
                            e.pos = None
                    elif op == "diag":
                        if e.state in ("running", "manual"):
                            raise ValueError("请先暂停")
                        if check is None:
                            check = asyncio.create_task(diagnostics())
                    elif op == "lookup":
                        if lookup is None:
                            request_id = c.get("id")
                            lookup = asyncio.create_task(places.search(str(v).strip()))
                    elif op in ("undo", "redo"):
                        src, dst = (undo, redo) if op == "undo" else (redo, undo)
                        if src and e.state not in ("running", "manual"):
                            dst.append((e.points, e.laps))
                            e.route(*src.pop())
                            rev += 1
                    elif op == "append":
                        if len(e.points) >= 10000:
                            raise ValueError("路线过长")
                        pts = e.points.copy()
                        closed = len(pts) > 2 and pts[0] == pts[-1]
                        if closed:
                            pts.pop()
                        pts.append(point(v))
                        if closed:
                            pts.append(pts[0])
                        remember()
                        e.route(pts, e.laps)
                        rev += 1
                    elif op in ("route", "import", "sample"):
                        pts = (
                            parse(v)
                            if op == "import"
                            else sample if op == "sample" else v
                        )
                        if len(pts) > 10000:
                            raise ValueError("路线过长")
                        laps = int(c.get("laps", 1))
                        if laps > 1 and pts and pts[0] != pts[-1]:
                            pts = pts + [pts[0]]
                        old = (e.points, e.laps)
                        e.route(pts, laps)
                        if old != (e.points, e.laps):
                            undo.append(old)
                            redo.clear()
                        rev += 1
                    elif op == "speed":
                        e.speed = max(0.1, min(40, float(v)))
                    elif op == "hz" and v in (1, 2, 5):
                        e.hz = v
                    elif op in ("set", "start", "move"):
                        target = (
                            point(v)
                            if op == "set"
                            else (
                                (e.pos or point(c["origin"]))
                                if op == "move"
                                else e.pos if e.state == "paused" else e.points[0]
                            )
                        )
                        if (
                            dev.active
                            and (not dev.last or distance(dev.last, target) > 1000)
                            and not c.get("ok")
                        ):
                            raise ValueError("超过 1 km，请确认目标")
                        if op == "set":
                            e.pos = target
                            e.state = "fixed"
                            e.meters = e.elapsed = 0
                        elif op == "start":
                            e.start()
                        else:
                            if e.state != "manual":
                                e.meters = e.elapsed = 0
                                e.pos = target
                            if v not in (
                                [1, 0],
                                [-1, 0],
                                [0, 1],
                                [0, -1],
                                [1, 1],
                                [1, -1],
                                [-1, 1],
                                [-1, -1],
                            ):
                                raise ValueError("方向无效")
                            e.direction = v
                            manual = now
                            e.state = "manual"
                            force = False
                        if force:
                            await dev.send(e.pos)
                            sent = now
                    elif op == "pause" and e.state == "running":
                        e.state = "paused"
                        await dev.send(e.pos)
                    elif op == "release" and e.state == "manual":
                        e.state = "idle"
                        await dev.send(e.pos)
                    elif op in ("stop", "clear"):
                        e.state = "idle"
                        e.meters = e.elapsed = 0
                        if op == "clear":
                            await dev.clear()
                            e.pos = None
                            say(
                                "已发送清除请求，请在手机确认"
                                if dev.active
                                else "已清除虚拟定位"
                            )
                if e.state in ("running", "manual") and now - sent >= 1 / e.hz:
                    await dev.send(e.pos)
                    sent = now
            except Exception as ex:
                e.state = "idle"
                last = time.monotonic()
                if dev.active and not isinstance(
                    ex, (ValueError, IndexError, KeyError)
                ):
                    try:
                        await dev.close()
                    except Exception:
                        pass
                    dev = Device()
                    e.pos = None
                    say("已断开，请检查手机实际定位。" + str(ex))
                else:
                    say(str(ex) or type(ex).__name__)
                force = True
            if force or now - emit >= (
                0.1 if e.state in ("manual", "running") or prev != e.state else 0.8
            ):
                show()
                emit = now
            await asyncio.sleep(0.012 if e.state in ("manual", "running") else 0.035)
    finally:
        phone.stop()
        await dev.close()


if __name__ == "__main__":
    asyncio.run(main())
