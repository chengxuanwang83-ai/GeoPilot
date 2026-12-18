import unittest, tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from core import load_sample
from device import usb_devices
from engine import Engine, distance


class Controls(unittest.TestCase):
    def test_demo_without_private_route(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root) / "HNroute.txt"
            pts, name = load_sample(p)
            self.assertEqual(name, "载入示例")
            self.assertGreater(len(pts), 3)
            p.write_text("broken")
            self.assertEqual(load_sample(p)[0], pts)
            self.assertEqual(p.read_text(), "broken")

    def test_diagonal_speed(self):
        for vec in [[1, 1], [-1, 1], [1, -1], [-1, -1]]:
            e = Engine()
            e.state = "manual"
            e.pos = [45, 120]
            e.direction = vec
            e.step(1)
            self.assertAlmostEqual(distance([45, 120], e.pos), e.speed, places=4)


class USB(unittest.IsolatedAsyncioTestCase):
    async def test_retry_filters_network(self):
        wired = SimpleNamespace(connection_type="USB")
        wireless = SimpleNamespace(connection_type="Network")
        with patch(
            "pymobiledevice3.usbmux.list_devices",
            side_effect=[ConnectionRefusedError(), [wireless], [wired, wireless]],
        ):
            self.assertEqual(await usb_devices(3), [wired])

    async def test_unavailable(self):
        with patch(
            "pymobiledevice3.usbmux.list_devices", side_effect=ConnectionRefusedError()
        ):
            with self.assertRaisesRegex(ConnectionError, "Apple"):
                await usb_devices(1)


class Geocoding(unittest.IsolatedAsyncioTestCase):
    async def test_cache_and_throttle(self):
        from places import Places

        places = Places()
        result = [dict(name="Test", p=[35, 139])]
        with patch.object(places, "request", return_value=result) as request:
            self.assertEqual(await places.search("Test"), result)
            self.assertEqual(await places.search("Test"), result)
            with self.assertRaises(ValueError):
                await places.search("Another")
            request.assert_called_once()
