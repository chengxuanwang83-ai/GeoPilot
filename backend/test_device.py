import unittest
from unittest.mock import AsyncMock
from device import Device


class Lifecycle(unittest.IsolatedAsyncioTestCase):
    async def test_reuse_and_clear(self):
        d = Device()
        d.active = True
        d.loc = AsyncMock()
        for i in range(10):
            await d.send([30, 120 + i * 0.00001])
        self.assertEqual(d.loc.set.await_count, 10)
        await d.close()
        d.loc.clear.assert_awaited_once()
        self.assertIsNone(d.last)

    async def test_failed_clear_releases_tunnel(self):
        d = Device()
        d.active = True
        d.loc = AsyncMock()
        await d.send([30, 120])
        d.loc.clear.side_effect = ConnectionError()
        cleanup = AsyncMock()
        d.stack.push_async_callback(cleanup)
        with self.assertRaises(ConnectionError):
            await d.close()
        cleanup.assert_awaited_once()
        self.assertFalse(d.active)

    async def test_virtual_only(self):
        d = Device()
        await d.send([30, 120])
        self.assertEqual(d.last, [30, 120])
        await d.close()
        self.assertIsNone(d.last)

    async def test_live_control_socket_does_not_block_handshake(self):
        import asyncio, json, subprocess
        from types import SimpleNamespace
        from unittest.mock import patch
        from contextlib import AsyncExitStack

        loop = asyncio.get_running_loop()

        async def helper(port, key):
            r, w = await asyncio.open_connection("127.0.0.1", port)
            w.write(json.dumps([key, "::1", 12345]).encode() + b"\n")
            await w.drain()
            try:
                return await r.read(1)
            finally:
                w.close()

        def launch(_, verb, exe, args, *rest):
            port, key = args.split()[-2:]
            self.peer = asyncio.run_coroutine_threadsafe(helper(int(port), key), loop)
            return 42

        d = Device()
        async with AsyncExitStack() as stack:
            for name in (
                "remote.remote_service_discovery.RemoteServiceDiscoveryService",
                "services.dvt.instruments.dvt_provider.DvtProvider",
                "services.dvt.instruments.location_simulation.LocationSimulation",
            ):
                stack.enter_context(patch("pymobiledevice3." + name))
            stack.enter_context(
                patch(
                    "pymobiledevice3.usbmux.list_devices",
                    return_value=[SimpleNamespace(connection_type="USB")],
                )
            )
            stack.enter_context(
                patch("ctypes.windll.shell32.ShellExecuteW", side_effect=launch)
            )
            try:
                await asyncio.wait_for(d.connect(), 3)
                self.assertTrue(d.active)
                self.assertFalse(self.peer.done())
            finally:
                await d.close()
            self.assertEqual(
                await asyncio.wait_for(asyncio.wrap_future(self.peer), 1), b""
            )

    async def test_transient_connect_same_tunnel(self):
        from unittest.mock import Mock

        d = Device()
        d.reader = Mock()
        d.reader.at_eof.return_value = False
        loc = AsyncMock()
        opening = AsyncMock(side_effect=[ConnectionRefusedError(), loc])
        await d.open_with_retry(opening)
        self.assertEqual(opening.await_count, 2)
        self.assertTrue(d.active)
        loc.set.assert_not_called()
        await d.close()

    async def test_never_retry_removed_device(self):
        from unittest.mock import Mock

        d = Device()
        d.reader = Mock()
        d.reader.at_eof.return_value = True
        opening = AsyncMock(side_effect=ConnectionResetError())
        with self.assertRaises(ConnectionResetError):
            await d.open_with_retry(opening)
        self.assertEqual(opening.await_count, 1)
