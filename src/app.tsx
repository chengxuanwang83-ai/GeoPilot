import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import Maps from "./maps";
import Tracking from "./tracking";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./style.css";
import {

  Route,
  MapPin,
  Gamepad2,
  Play,
  Pause,
  Square,
  LocateFixed,
  Undo2,
  Redo2,
  Trash2,
  FolderOpen,
  Download,
  Smartphone,
  Monitor,
  Activity,
  RotateCcw,
  Minimize2,
  Maximize2,
  Bookmark,
  Plus,
  Minus,
  Layers,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Repeat,
  Search,
  Sun,
  Moon,
  X,
  ChevronRight,
} from "lucide-react";

type P = [number, number];
const clock = (t: number) =>
  [Math.floor(t / 60), Math.floor(t % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const coord = (p: P) => p?.map((n) => n.toFixed(6)).join(", ");
const send = (op: string, v?: any, more = {}) =>
  invoke("exchange", { cmd: { op, v, ...more } });
// A Leaflet world copy can report e.g. 282.524414 instead of -77.475586.
const canonical = ([lat, lon]: P): P => [
  lat,
  Math.abs(lon) <= 180 ? lon : L.Util.wrapNum(lon, [-180, 180], true),
];
const modes = ["路线", "定点", "摇杆"];
const dirs: P[] = [
  [1, 0],
  [0, -1],
  [-1, 0],
  [0, 1],
];
const labels = ["向北 ↑ / W", "向西 ← / A", "向南 ↓ / S", "向东 → / D"];
const bindings = new Map<string, number>([
  ["arrowup", 0],
  ["w", 0],
  ["arrowleft", 1],
  ["a", 1],
  ["arrowdown", 2],
  ["s", 2],
  ["arrowright", 3],
  ["d", 3],
] as const);
function App() {
  const [s, S] = useState<any>(),
    [mode, M] = useState(0),
    [target, T] = useState<P>(),
    [msg, N] = useState(""),
    [device, D] = useState(false),
    [showCheck, showReport] = useState(false),
    [mini, B] = useState(false),
    [dark, H] = useState(false),
    [layers, A] = useState(false),
    [leaflet, setLeaflet] = useState<L.Map>(),
    [request, R] = useState(0),
    [query, Q] = useState(""),
    [library, F] = useState(false),
    [saves, Z] = useState<any[]>(
      JSON.parse(localStorage.routes || "[]").map((item) => ({
        ...item,
        pts: item.pts.map(canonical),
      })),
    ),
    [busy, U] = useState(false);
  const [waypoints, setWaypoints] = useState<P[]>([]);
  const pressed = useRef(new Map<string, number>());
  const [motion, setMotion] = useState<P>([0, 0]);
  const map = useRef<L.Map>(null),
    path = useRef<L.LayerGroup>(null),
    pin = useRef<L.CircleMarker>(null),
    file = useRef<HTMLInputElement>(null);
  const live = useRef<any>({}),
    fit = useRef(true),
    last = useRef(0),
    hold = useRef<any>(null);
  live.current = {
    s,
    mode,
    target,
    mini,
    busy,
    blocked: !mini && (showCheck || library || device),
  };
  const moving = busy || s?.state === "running" || s?.state === "manual";
  function frame(pts: P[]) {
    if (pts.length)
      map.current.fitBounds(L.latLngBounds(pts), {
        animate: false,
        padding: [65, 85],
        maxZoom: 18,
      });
  }
  function route(pts: P[], laps = 1, focus = false) {
    if (focus || !pts.length) setWaypoints([]);
    fit.current = focus;
    send("route", pts, { laps });
  }
  function act(op: string, v?: any) {
    let p = op === "start" ? (s.state === "paused" ? s.pos : s.points[0]) : v;
    if (!p || busy) return;
    if (
      s.real &&
      (!s.last || L.latLng(s.last).distanceTo(p) > 1000) &&
      !confirm("发送到 iPhone？  " + coord(p))
    )
      return;
    send(op, v, { ok: true });
  }
  function halt() {
    if (hold.current !== null) {
      clearInterval(hold.current);
      hold.current = null;
      send("release");
    }
    setMotion([0, 0]);
  }
  function release() {
    pressed.current.clear();
    halt();
  }
  function updateMotion() {
    const active = new Set(pressed.current.values());
    const v: P = [
      Number(active.has(0)) - Number(active.has(2)),
      Number(active.has(3)) - Number(active.has(1)),
    ];
    if (!v[0] && !v[1]) return halt();
    const { mode, s } = live.current;
    if (mode !== 2 || live.current.busy || !s || s.state === "running")
      return release();
    if (hold.current !== null) clearInterval(hold.current);
    let origin = s.pos || live.current.target || s.points[0];
    if (!origin) {
      N("请先在地图上选择起点");
      return;
    }
    if (s.real && !s.last) {
      N("请先点击「设为起点」确认真机位置");
      return;
    }
    setMotion(v);
    const tick = () => send("move", v, { origin });
    tick();
    hold.current = setInterval(tick, 180);
  }
  useEffect(() => {
    let polling = false;
    const poll = async () => {
      if (polling) return;
      polling = true;
      try {
        const raw = await invoke<string>("exchange");
        if (raw === "offline") throw Error("后端已退出，请重启 GeoPilot");
        if (raw) {
          const x = JSON.parse(raw);
          if (live.current.s?.real && !x.real) release();
          S(x);
          if (x.notice !== last.current) {
            N(x.msg);
            last.current = x.notice;
            U(false);
          }
        }
      } catch (e) {
        N(String(e));
      } finally {
        polling = false;
      }
    };
    poll();
    let timer = setInterval(poll, 100);
    const down = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        ["z", "y"].includes(e.key.toLowerCase()) &&
        live.current.mode === 0 &&
        !live.current.busy &&
        !["manual", "running"].includes(live.current.s?.state) &&
        !(e.target instanceof HTMLInputElement)
      ) {
        e.preventDefault();
        if (!e.repeat)
          send(e.shiftKey || e.key.toLowerCase() === "y" ? "redo" : "undo");
        return;
      }
      const key = e.key.toLowerCase(),
        id = bindings.get(key);
      if (
        id === undefined ||
        live.current.mode !== 2 ||
        live.current.blocked ||
        live.current.busy ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.isComposing
      )
        return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,select,textarea,[contenteditable=true],.pop")
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat || pressed.current.has(key)) return;
      pressed.current.set(key, id);
      updateMotion();
    };
    const up = (e: KeyboardEvent) => {
      if (pressed.current.delete(e.key.toLowerCase())) updateMotion();
    };
    const pointerEnd = (e: PointerEvent) => {
      if (pressed.current.delete("p" + e.pointerId)) updateMotion();
    };
    const focusChanged = (e: FocusEvent) => {
      if (
        pressed.current.size &&
        e.target instanceof HTMLElement &&
        e.target.closest("input,select,textarea,[contenteditable=true],.pop")
      )
        release();
    };
    document.addEventListener("focusin", focusChanged);
    const hidden = () => {
      if (document.hidden) release();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("pointerup", pointerEnd);
    window.addEventListener("pointercancel", pointerEnd);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("focusin", focusChanged);
      clearInterval(timer);
      release();
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("pointerup", pointerEnd);
      window.removeEventListener("pointercancel", pointerEnd);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, []);
  useEffect(() => {
    if (!s || map.current) return;
    let m = (map.current = L.map("map", {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: 0,
      maxZoom: 19,
      zoomAnimation: false,
      attributionControl: true,
      doubleClickZoom: false,
    }).setView(s.points[0] || [0, 0], 17));
    setLeaflet(m);
    m.attributionControl.setPrefix(false);
    path.current = L.layerGroup().addTo(m);
    m.on("click", ({ latlng: p }) => {
      const { s, mode, busy } = live.current;
      if (busy) return;
      if (["running", "manual"].includes(s.state)) return;
      R(0);
      const pt = canonical([p.lat, p.lng]);
      if (pt[1] !== p.lng) m.panTo(pt, { animate: false });
      if (mode === 0) {
        send("append", pt);
      } else {
        T(pt);
        Q(coord(pt));
        if (mode === 2 && s.pos) N("点击「设为起点」后从新位置移动");
      }
    });
    new ResizeObserver(() => m.invalidateSize()).observe(m.getContainer());
  }, [!!s]);
  useEffect(() => {
    if (!s) return;
    const g = path.current;
    g.clearLayers();
    const ps: P[] = s.points;
    if (fit.current && ps.length) {
      frame(ps);
      fit.current = false;
    }
    if (mode === 0 && ps.length) {
      for (const point of waypoints) {
        L.circleMarker(point, {
          className: "gpx-waypoint", radius: 6, weight: 2,
          color: "#fff", fillColor: "#ae54ca", fillOpacity: 1,
          bubblingMouseEvents: false,
        }).bindTooltip("GPX 独立标记 · 不计入里程").addTo(g);
      }
      L.polyline(ps, { color: "white", weight: 9, opacity: 0.9 }).addTo(g);
      const line = L.polyline(ps, {
        color: "#1466ed",
        weight: 5,
        bubblingMouseEvents: false,
      }).addTo(g);
      if (!moving)
        line.on("click", ({ latlng }) => {
          const m = map.current,
            q = m.latLngToLayerPoint(latlng);
          let index = 1,
            best = Infinity;
          for (let i = 1; i < ps.length; i++) {
            const d = L.LineUtil.pointToSegmentDistance(
              q,
              m.latLngToLayerPoint(ps[i - 1]),
              m.latLngToLayerPoint(ps[i]),
            );
            if (d < best) {
              index = i;
              best = d;
            }
          }
          const next = ps.slice();
          next.splice(index, 0, canonical([latlng.lat, latlng.lng]));
          route(next, s.laps);
        });
      ps.forEach((p, i) => {
        if (i === ps.length - 1 && coord(p) === coord(ps[0])) return;
        let big = !i || i === ps.length - 1;
        if (i && (moving || (!big && ps.length > 250))) return;
        let marker = L.marker(p, {
          draggable: !moving,
          icon: L.divIcon({
            className: big ? "node end" : "node",
            iconSize: big ? [24, 24] : [8, 8],
            html: big ? (i ? "终" : "起") : "",
          }),
        }).addTo(g);
        function change(pt?: P) {
          let next = ps.slice(),
            closed = coord(ps[0]) === coord(ps.at(-1));
          if (closed) next.pop();
          next.splice(i, 1, ...(pt ? [pt] : []));
          if (closed && next.length > 1) next.push(next[0]);
          route(next, s.laps);
        }
        marker.on("dragend", () => {
          let a = marker.getLatLng();
          change(canonical([a.lat, a.lng]));
        });
        marker.on("contextmenu", () => {
          if (!moving) change();
        });
      });
    } else if (target)
      L.marker(target, {
        icon: L.divIcon({ className: "target", iconSize: [22, 22] }),
      }).addTo(g);
  }, [s?.rev, mode, target, moving, waypoints]);
  useEffect(() => {
    if (!s) return;
    if (!s.last) {
      pin.current?.remove();
      pin.current = null;
      return;
    }
    if (!pin.current)
      pin.current = L.circleMarker(s.last, {
        radius: 9,
        weight: 4,
        color: "white",
        fillColor: "#00a87b",
        fillOpacity: 1,
        pane: "tooltipPane",
      }).addTo(map.current);
    pin.current.setLatLng(s.last);
    if (
      moving &&
      !mini &&
      (!s.phone?.pos || s.phone?.age > 10) &&
      !map.current.getBounds().pad(-0.1).contains(s.last)
    )
      map.current.panTo(s.last);
  }, [s?.last?.join(), mini]);
  useEffect(() => {
    if (!msg || busy) return;
    const t = setTimeout(() => N(""), 7500);
    return () => clearTimeout(t);
  }, [msg, busy]);
  if (!s) return <center>{msg || "正在启动 GeoPilot…"}</center>;
  const ps: P[] = s.points,
    selected = target || s.pos || ps[0],
    running = s.state === "running",
    paused = s.state === "paused";
  function save() {
    let pts = mode === 0 ? ps : [selected];
    if (!pts[0]) return;
    let a = [
      {
        pts,
        name: (mode === 0 ? "路线 " : "位置 ") + new Date().toLocaleString(),
      },
      ...saves,
    ];
    localStorage.routes = JSON.stringify(a);
    Z(a);
    N("已保存到本机收藏");
  }
  async function load(f: File) {
    if (!f || moving) return;
    if (f.size > 2000000) return N("文件不能超过 2 MB");
    const txt = await f.text();
    M(0);
    fit.current = true;
    if (f.name.toLowerCase().endsWith(".gpx")) {
      const doc = new DOMParser().parseFromString(txt, "text/xml");
      const track = [...doc.getElementsByTagNameNS("*", "trkpt")];
      const planned = [...doc.getElementsByTagNameNS("*", "rtept")];
      const marks = [...doc.getElementsByTagNameNS("*", "wpt")];
      const nodes = track.length ? track : planned.length ? planned : marks;
      if (!nodes.length) return N("未找到 GPX 坐标");
      const coords = (p: Element): P => {
        const value = (key: string) => Number(p.getAttribute(key)?.trim() || NaN);
        return [value("lat"), value("lon")];
      };
      const valid = ([lat, lon]: P) => Math.abs(lat) <= 85 && Math.abs(lon) <= 180;
      const pts = nodes.map(coords);
      if (pts.length > 10000 || !pts.every(valid))
        return N("GPX 路线坐标无效或超过 10000 个节点");
      route(pts, 1, true);
      if (nodes !== marks) setWaypoints(marks.map(coords).filter(valid));
    } else {
      setWaypoints([]);
      send("import", txt);
    }
  }
  function download() {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [
          '<gpx version="1.1" creator="GeoPilot" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>' +
            ps
              .map(([a, b]) => '<trkpt lat="' + a + '" lon="' + b + '"/>')
              .join("") +
            "</trkseg></trk></gpx>",
        ],
        { type: "application/gpx+xml" },
      ),
    );
    a.download = "GeoPilot.gpx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function search() {
    if (moving || !query.trim()) return;
    if (!/^[0-9+.,，\s-]+$/.test(query.trim())) {
      if (s.looking) return;
      const id = Date.now();
      R(id);
      send("lookup", query, { id });
      return;
    }
    const p = query
      .trim()
      .split(/[,，\s]+/)
      .map(Number) as P;
    if (
      p.length !== 2 ||
      !p.every(Number.isFinite) ||
      Math.abs(p[0]) > 85 ||
      Math.abs(p[1]) > 360
    )
      return N("请输入 WGS-84 纬度、经度，例如 48.8583, 2.2945");
    pick(p);
  }
  function pick(p: P) {
    if (moving) return;
    R(0);
    p = canonical(p);
    Q(coord(p));
    T(p);
    M(1);
    fit.current = false;
    map.current.stop().setView(p, 17, { animate: false });
  }
  const toggle = (
    <button
      disabled={busy}
      title="置顶迷你窗"
      onClick={async () => {
        await invoke("mini", { on: !mini });
        B(!mini);
      }}
    >
      {mini ? <Maximize2 /> : <Minimize2 />}
    </button>
  );
  const play = (
    <button
      className="primary"
      disabled={busy || (mode === 0 ? !s.length : !selected)}
      onClick={() =>
        running
          ? send("pause")
          : mode === 0
            ? act("start")
            : act("set", selected)
      }
    >
      {running ? <Pause /> : mode === 0 ? <Play /> : <MapPin />}
      {running
        ? "暂停"
        : mode === 0
          ? paused
            ? "继续"
            : "开始运动"
          : mode === 1
            ? "设置定位"
            : "设为起点"}
    </button>
  );
  const stop = mode !== 1 && (
    <button
      title="停止移动并重置进度，保留当前位置"
      disabled={busy || (!moving && !paused && !s.meters)}
      onClick={() => {
        release();
        send("stop");
      }}
    >
      <Square />
    </button>
  );
  const speed = (
    <input
      type="range"
      min=".5"
      max="20"
      step=".1"
      value={s.speed}
      onChange={(e) => send("speed", +e.target.value)}
    />
  );
  const gap = selected && s.last ? L.latLng(selected).distanceTo(s.last) : null;
  const delta =
    gap === null
      ? "尚未发送"
      : gap < 0.1
        ? "与目标重合"
        : gap >= 1000
          ? (gap / 1000).toFixed(2) + " km"
          : gap.toFixed(1) + " m";
  const status = s.real ? "iPhone" : "虚拟设备";
  return (
    <main
      className={dark ? "dark" : ""}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        load(e.dataTransfer.files[0]);
      }}
    >
      <div hidden={!mini} className="mini">
        <div className="row">
          <b>{status}</b>
          {mode === 1 ? (
            "定点定位"
          ) : (
            <>
              {clock(s.elapsed)} · {s.meters.toFixed(0)} m
            </>
          )}
          {toggle}
        </div>
        <div className="row">
          {mode === 1 ? (
            <>
              <small>目标</small>
              <code>{coord(selected) || "请选择位置"}</code>
            </>
          ) : (
            <>
              {speed}
              {s.speed.toFixed(1)} m/s
            </>
          )}
        </div>
        <div className="row">
          {play}
          {stop}
          <button
            onClick={() => {
              release();
              send("clear");
            }}
          >
            清除定位
          </button>
        </div>
      </div>
      <div hidden={mini}>
        <header>
          <i>
            <img width="35" height="35" src={new URL("./mark.svg",import.meta.url).href} alt="" />
          </i>
          <strong>GeoPilot</strong>
          <span className="divider" />
          定位工作台
          <div className="spacer" />
          <button
            className="chip"
            onClick={() => {
              showReport(false);
              D(!device);
            }}
          >
            {s.real ? <Smartphone /> : <Monitor />}
            {status}
            <ChevronRight />
          </button>
          <button
            title="诊断"
            disabled={busy || moving}
            onClick={() => {
              D(false);
              F(false);
              showReport(true);
              send("diag");
            }}
          >
            <Activity />
          </button>
          <button title="主题" onClick={() => H(!dark)}>
            {dark ? <Sun /> : <Moon />}
          </button>
          {toggle}
        </header>
        <section>
          <div className="canvas">
            <div id="map" />
            <Maps
              map={leaflet}
              open={layers}
              close={() => A(false)}
              notify={N}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                search();
              }}
            >
              <Search />
              <input
                disabled={running || busy}
                placeholder="搜索地名或输入纬度、经度"
                title="提交地名将查询 Nominatim，输入坐标在本机处理"
                value={query}
                onChange={(e) => {
                  R(0);
                  Q(e.target.value);
                }}
              />
              <button disabled={moving}>前往</button>
            </form>
            {request !== 0 && !moving && (
              <div className="pop results">
                <div className="row">
                  <small>地名查询 · © OpenStreetMap / Nominatim</small>
                  <button onClick={() => R(0)}>
                    <X />
                  </button>
                </div>
                {s.found?.id !== request
                  ? "搜索中…"
                  : s.found.error ||
                    (!s.found.rows.length
                      ? "未找到，请补充城市名"
                      : s.found.rows.map((r, i) => (
                          <button key={i} onClick={() => pick(r.p)}>
                            {r.name}
                          </button>
                        )))}
              </div>
            )}
            <Tracking map={map} s={s} send={send} mini={mini} />
            <div className="tools">
              {[Plus, Minus, Layers, LocateFixed].map((Icon, i) => (
                <button
                  key={i}
                  title={
                    ["放大", "缩小", "底图与离线地图", "回到路线或定位"][i]
                  }
                  onClick={() => {
                    let m = map.current;
                    if (i === 0) m.zoomIn();
                    if (i === 1) m.zoomOut();
                    if (i === 2) A(!layers);
                    if (i === 3)
                      mode === 0 ? frame(ps) : selected && m.panTo(selected);
                  }}
                >
                  <Icon />
                </button>
              ))}
            </div>
            <div className="hint">
              {moving
                ? "正在移动"
                : mode === 0
                  ? "点线插入 · 拖动调整 · 右键删点"
                  : mode === 1
                    ? "点击地图选择位置"
                    : "方向键 / WASD · 双键斜移 · 松开即停"}
            </div>
          </div>
          <aside>
            <nav>
              {[Route, MapPin, Gamepad2].map((Icon, i) => (
                <button
                  key={i}
                  disabled={moving}
                  className={mode === i ? "active" : ""}
                  onClick={() => {
                    if (mode !== i) {
                      release();
                      send("stop");
                      M(i);
                    }
                  }}
                >
                  <Icon />
                  {modes[i]}
                </button>
              ))}
            </nav>
            <div className="row">
              <h3>{["路线编辑", "定点定位", "方向控制"][mode]}</h3>
              <div>
                <button title="收藏当前" onClick={save}>
                  <Bookmark />
                </button>
                <button title="管理收藏" onClick={() => F(!library)}>
                  <FolderOpen />
                </button>
              </div>
            </div>
            {mode === 0 ? (
              <>
                <div className="row">
                  <b>{ps.length} 个节点</b>
                  <small>单圈 {s.length.toFixed(1)} m</small>
                </div>
                <div className="row edit">
                  <input
                    hidden
                    type="file"
                    ref={file}
                    accept=".txt,.gpx"
                    onChange={(e) => {
                      load(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    disabled={moving}
                    onClick={() => file.current.click()}
                  >
                    导入
                  </button>
                  <button
                    disabled={!ps.length}
                    onClick={download}
                    title="导出 GPX"
                  >
                    <Download />
                  </button>
                  <button
                    disabled={moving || !s.canUndo}
                    onClick={() => send("undo")}
                    title="撤销 Ctrl+Z"
                  >
                    <Undo2 />
                  </button>
                  <button
                    disabled={moving || !s.canRedo}
                    onClick={() => send("redo")}
                    title="重做 Ctrl+Y"
                  >
                    <Redo2 />
                  </button>
                  <button
                    disabled={moving || ps.length < 2}
                    title="闭合路线"
                    onClick={() =>
                      route(
                        coord(ps[0]) === coord(ps.at(-1)) ? ps : [...ps, ps[0]],
                      )
                    }
                  >
                    <Repeat />
                  </button>
                  <button
                    disabled={moving}
                    onClick={() => route([])}
                    title="清空"
                  >
                    <Trash2 />
                  </button>
                </div>
                <div className="row">
                  循环圈数{" "}
                  <button
                    disabled={moving}
                    onClick={() => {
                      fit.current = true;
                      setWaypoints([]);
                      send("sample");
                    }}
                  >
                    {s.sampleName || "载入示例"}
                  </button>
                  <select
                    disabled={moving}
                    value={s.laps}
                    onChange={(e) => route(ps, +e.target.value)}
                  >
                    {[1, 2, 3, 4, 5, 8, 10, 20, 50, 100].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <>
                <small>目标位置 · WGS-84</small>
                <p>{coord(selected) || "请在地图上选点"}</p>
                {mode === 2 && (
                  <div className="pad">
                    {[ArrowUp, ArrowLeft, ArrowDown, ArrowRight].map((I, i) => (
                      <button
                        key={i}
                        title={labels[i]}
                        aria-label={labels[i]}
                        aria-pressed={
                          dirs[i][0] * motion[0] + dirs[i][1] * motion[1] > 0
                        }
                        onLostPointerCapture={(e) => {
                          if (pressed.current.delete("p" + e.pointerId))
                            updateMotion();
                        }}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          pressed.current.set("p" + e.pointerId, i);
                          updateMotion();
                        }}
                      >
                        <I />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            <hr />
            {mode === 1 ? (
              <>
                <small>
                  点击地图或输入经纬度选点。点击「设置定位」后才会发送坐标。
                </small>
                <div className="spacer" />
                <article>
                  <div className="row">
                    <small>{s.real ? "上次发送位置" : "上次虚拟定位"}</small>
                    <small>{status}</small>
                  </div>
                  <code>{coord(s.last) || "—"}</code>
                  <div className="row">
                    <small>距目标</small>
                    <b className="blue">{delta}</b>
                  </div>
                </article>
              </>
            ) : (
              <>
                {" "}
                <div className="row">
                  <h3>移动速度</h3>
                  <b className="blue">{s.speed.toFixed(1)} m/s</b>
                </div>
                {speed}
                <div className="row">
                  <small>
                    {(s.speed * 3.6).toFixed(1)} km/h · {clock(1000 / s.speed)}{" "}
                    /km
                  </small>
                  <select
                    value={s.hz}
                    onChange={(e) => send("hz", +e.target.value)}
                  >
                    {[1, 2, 5].map((n) => (
                      <option key={n} value={n}>
                        {n} Hz
                      </option>
                    ))}
                  </select>
                </div>
                <div className="spacer" />
                <article>
                  <div className="row">
                    <small>
                      {
                        {
                          idle: "就绪",
                          fixed: "已定点",
                          running: "运动中",
                          paused: "已暂停",
                          done: "已完成",
                          manual: "手动移动",
                        }[s.state]
                      }
                    </small>
                    <small>
                      {mode === 0
                        ? Math.min(
                            s.laps,
                            1 + Math.floor(s.meters / (s.length || 1)),
                          ) +
                          " / " +
                          s.laps +
                          " 圈 · " +
                          s.total.toFixed(0) +
                          " m"
                        : status}
                    </small>
                  </div>
                  <div className="row">
                    <strong>
                      {s.meters.toFixed(1)} <small>m</small>
                    </strong>
                    <strong>{clock(s.elapsed)}</strong>
                  </div>
                  {mode === 0 && (
                    <progress max={s.total || 1} value={s.meters} />
                  )}
                  <small>已发送　{coord(s.last) || "—"}</small>
                </article>
              </>
            )}
            <div className="row actions">
              {play}
              {stop}
            </div>
            <button
              onClick={() => {
                release();
                send("clear");
              }}
            >
              <RotateCcw />
              {s.real ? "请求恢复真实定位" : "清除虚拟定位"}
            </button>
          </aside>
        </section>
        {showCheck && (
          <div className="pop diagnostic">
            <div className="row">
              <h3>连接诊断</h3>
              <button title="关闭诊断" onClick={() => showReport(false)}>
                <X />
              </button>
            </div>
            {s.checking || !s.report ? (
              <p>正在检查 Apple 通信、USB 和本机网络…</p>
            ) : (
              s.report.map(([name, ok, detail]) => (
                <div className="checkline" key={name}>
                  <b className={ok === null ? "" : ok ? "good" : "warn"}>
                    {ok === null ? "· " : ok ? "✓ " : "! "}
                    {name}
                  </b>
                  <small>{detail}</small>
                </div>
              ))
            )}
            <small>
              检测只读。列出虚拟接口不代表存在冲突，回环正常也不能证明隧道已连接。
            </small>
            <button
              className="primary"
              disabled={moving || s.checking}
              onClick={() => send("diag")}
            >
              重新检测
            </button>
          </div>
        )}
        {device && (
          <div className="pop">
            <h3>设备连接</h3>
            <p>
              {s.real
                ? "当前控制真实 iPhone"
                : "当前仅在电脑上模拟。请用 USB 连接一台已解锁的 iPhone，信任电脑并开启开发者模式。"}
            </p>
            <button
              disabled={busy || moving}
              className="primary"
              onClick={() => {
                U(true);
                D(false);
                N("正在切换设备，请留意系统授权窗口");
                send(s.real ? "disconnect" : "connect");
              }}
            >
              {s.real ? "断开并清除定位" : "连接 iPhone"}
            </button>
            <button onClick={() => D(false)}>关闭</button>
          </div>
        )}
        {library && (
          <div className="pop">
            <div className="row">
              <h3>本机收藏</h3>
              <button onClick={() => F(false)}>
                <X />
              </button>
            </div>
            {!saves.length && "点击书签图标收藏当前位置或路线"}
            {saves.map(({ pts, name }, i) => (
              <div key={i} className="row">
                <button
                  disabled={moving}
                  onClick={() => {
                    F(false);
                    if (pts.length === 1) {
                      M(1);
                      T(pts[0]);
                      frame(pts);
                    } else {
                      M(0);
                      route(pts, 1, true);
                    }
                  }}
                >
                  {name}
                </button>
                <button
                  onClick={() => {
                    let a = saves.filter((_, j) => i !== j);
                    Z(a);
                    localStorage.routes = JSON.stringify(a);
                  }}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {msg && (
        <div className="toast" onClick={() => N("")}>
          {msg}
          <X />
        </div>
      )}
    </main>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
