"""Elevated tunnel owner. Accepts no commands from the normal process."""

import asyncio, sys, json
from pymobiledevice3.lockdown import create_using_usbmux
from pymobiledevice3.remote.common import TunnelProtocol
from pymobiledevice3.remote.module_imports import start_tunnel
from pymobiledevice3.remote.tunnel_service import CoreDeviceTunnelProxy


async def serve():
    reader, writer = await asyncio.open_connection("127.0.0.1", int(sys.argv[1]))
    try:
        lock = await create_using_usbmux(connection_type="USB")
        if not await lock.get_developer_mode_status():
            raise RuntimeError("请开启开发者模式")
        proxy = await CoreDeviceTunnelProxy.create(lock)
        async with start_tunnel(proxy, protocol=TunnelProtocol.TCP) as t:
            writer.write(json.dumps([sys.argv[2], t.address, t.port]).encode() + b"\n")
            await writer.drain()
            await asyncio.wait(
                [
                    asyncio.create_task(reader.read(1)),
                    asyncio.create_task(t.client.wait_closed()),
                ],
                return_when=asyncio.FIRST_COMPLETED,
            )
    except Exception as e:
        writer.write(
            json.dumps([sys.argv[2], str(e) or type(e).__name__]).encode() + b"\n"
        )
        await writer.drain()
    finally:
        writer.close()


asyncio.run(serve())
