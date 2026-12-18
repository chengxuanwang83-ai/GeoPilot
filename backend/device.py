import asyncio, ctypes, json, secrets, sys, subprocess, socket
from contextlib import AsyncExitStack
from pathlib import Path


async def usb_devices(attempts=2):
    from pymobiledevice3.usbmux import list_devices

    for attempt in range(attempts):
        try:
            devices = await asyncio.wait_for(list_devices(), 3)
        except (OSError, asyncio.TimeoutError) as exc:
            if attempt + 1 == attempts:
                raise ConnectionError(
                    "无法访问 Apple 设备通信进程，请检查 Apple 移动设备组件，或打开 iTunes 后重试。"
                ) from exc
        else:
            usb = [d for d in devices if d.connection_type == "USB"]
            if usb or attempt + 1 == attempts:
                return usb
        await asyncio.sleep(0.55)


async def diagnostics():
    report = []
    for addr in ("127.0.0.1", "::1"):
        try:
            async with await asyncio.start_server(
                lambda r, w: w.close(), addr, 0
            ) as srv:
                _, w = await asyncio.wait_for(
                    asyncio.open_connection(addr, srv.sockets[0].getsockname()[1]), 2
                )
                w.close()
            report.append([addr + " 回环", True, "通信正常"])
        except Exception as e:
            report.append([addr + " 回环", False, str(e) or "连接超时"])
    names = ""
    try:
        import winreg

        key = r"SYSTEM\CurrentControlSet\Control\Network\{4D36E972-E325-11CE-BFC1-08002BE10318}"
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, key) as adapters:
            for i in range(winreg.QueryInfoKey(adapters)[0]):
                try:
                    with winreg.OpenKey(
                        adapters, winreg.EnumKey(adapters, i) + r"\Connection"
                    ) as sub:
                        n = winreg.QueryValueEx(sub, "Name")[0]
                        if any(
                            k in n.lower()
                            for k in ["meta", "tun", "clash", "tailscale"]
                        ):
                            names += n + " "
                except OSError:
                    pass
    except OSError:
        pass
    try:
        ds = await usb_devices()
        report.append(["Apple 通信", True, "后台接口可用，无需打开 iTunes 窗口"])
        report.append(
            [
                "USB 设备",
                len(ds) == 1,
                f"识别到 {len(ds)} 台"
                + ("，请仅连接一台已解锁并信任本机的设备" if len(ds) != 1 else ""),
            ]
        )
    except Exception as err:
        report.append(["Apple 通信", False, str(err) or type(err).__name__])
    report.append(["已安装虚拟接口", None, names.strip() or "未识别"])
    return report


class Device:
    def __init__(self):
        self.stack = AsyncExitStack()
        self.active = False
        self.last = None
        self.reader = None

    async def connect(self):
        from pymobiledevice3.remote.remote_service_discovery import (
            RemoteServiceDiscoveryService,
        )
        from pymobiledevice3.services.dvt.instruments.dvt_provider import DvtProvider
        from pymobiledevice3.services.dvt.instruments.location_simulation import (
            LocationSimulation,
        )

        devices = await usb_devices(3)
        if len(devices) != 1:
            raise ValueError("请只连接一台已解锁、信任电脑的 iPhone")
        future = asyncio.get_running_loop().create_future()
        key = secrets.token_hex(24)

        async def accept(r, w):
            try:
                result = json.loads(await asyncio.wait_for(r.readline(), 30))
                if result[0] == key and not future.done():
                    future.set_result((r, w, result[1:]))
                    return
            except Exception:
                pass
            w.close()

        server = await asyncio.start_server(accept, "127.0.0.1", 0)
        try:
            args = subprocess.list2cmdline(
                [
                    "-I",
                    str(Path(__file__).with_name("helper.py")),
                    str(server.sockets[0].getsockname()[1]),
                    key,
                ]
            )
            ret = await asyncio.to_thread(
                ctypes.windll.shell32.ShellExecuteW,
                None,
                "runas",
                sys.executable,
                args,
                None,
                0,
            )
            if ret <= 32:
                raise RuntimeError("隧道授权已取消或启动失败")
            self.reader, w, info = await asyncio.wait_for(future, 35)
            self.stack.callback(w.close)
        finally:
            # Python 3.12 wait_closed also waits for our live tunnel control socket.
            # Stop accepting here. AsyncExitStack owns the socket until disconnect.
            server.close()
        if len(info) != 2:
            raise RuntimeError(info[0])

        async def open_services(enter):
            rsd = await enter(RemoteServiceDiscoveryService(tuple(info)))
            dvt = await enter(DvtProvider(rsd))
            return await enter(LocationSimulation(dvt))

        await self.open_with_retry(open_services)

    async def open_with_retry(self, open_services):
        # A new adapter can precede its IPv6 route. Only retry inside the same live tunnel.
        for attempt in range(2):
            try:
                async with AsyncExitStack() as transient:
                    self.loc = await asyncio.wait_for(
                        open_services(transient.enter_async_context), 7
                    )
                    self.stack.push_async_callback(transient.pop_all().aclose)
                    self.active = True
                    return
            except PermissionError:
                raise
            except (OSError, asyncio.TimeoutError):
                if attempt or self.reader.at_eof():
                    raise
                await asyncio.sleep(0.5)

    async def send(self, p):
        if self.active:
            self.last = p
            await asyncio.wait_for(self.loc.set(*p), 3)
        self.last = p

    async def clear(self):
        if self.active and self.last is not None:
            await asyncio.wait_for(self.loc.clear(), 3)
        self.last = None

    async def close(self):
        try:
            await self.clear()
        finally:
            self.active = False
            await asyncio.wait_for(self.stack.aclose(), 5)
