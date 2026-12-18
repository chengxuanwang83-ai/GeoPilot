import unittest, sys, subprocess, json
from pathlib import Path
from engine import Engine, distance, point


class Tests(unittest.TestCase):
    def setUp(self):
        self.e = e = Engine()
        e.route([[30, 120], [30, 120], [30.001, 120], [30, 120]], 2)

    def test_pause_resume(self):
        e = self.e
        e.start()
        e.step(2)
        e.state = "paused"
        e.step(2000)
        self.assertEqual(e.meters, 10)
        e.speed = 2
        e.start()
        e.step(2)
        self.assertEqual(e.meters, 14)
        self.assertAlmostEqual(distance(e.pos, e.points[0]), 14)

    def test_laps_end(self):
        e = self.e
        e.start()
        e.step(10000)
        self.assertEqual(e.pos, e.points[-1])
        self.assertEqual(e.state, "done")
        self.assertAlmostEqual(e.elapsed, e.total / e.speed)
        e.start()
        self.assertEqual(e.meters, 0)

    def test_manual(self):
        e = self.e
        e.pos = [30, 120]
        e.direction = [1, 1]
        e.state = "manual"
        e.step(1)
        self.assertAlmostEqual(distance(e.pos, [30, 120]), 5, places=4)

    def test_bounds(self):
        for p in ([91, 0], [0, -181], [float("nan"), 0]):
            with self.assertRaises(ValueError):
                point(p)

    def test_empty(self):
        self.e.route([], 1)
        with self.assertRaises(ValueError):
            self.e.start()

    def test_virtual_protocol(self):
        lines = [
            dict(op="start"),
            dict(op="pause"),
            dict(op="clear"),
            dict(op="set", v=[31, 115]),
            dict(op="clear"),
        ]
        p = subprocess.run(
            [sys.executable, str(Path(__file__).with_name("core.py"))],
            text=True,
            input="".join(json.dumps(x) + "\n" for x in lines),
            capture_output=True,
            timeout=5,
        )
        self.assertEqual(p.returncode, 0, p.stderr)
        ss = list(map(json.loads, p.stdout.splitlines()))
        self.assertTrue(all(not s["real"] for s in ss))
        self.assertGreater(ss[0]["length"], 0)
        self.assertEqual(ss[-2]["last"], [31, 115])
        self.assertIsNone(ss[-1]["last"])
