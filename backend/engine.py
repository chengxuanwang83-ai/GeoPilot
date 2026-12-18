import math, bisect


def distance(a, b):
    x, y = map(math.radians, (a[0], b[0]))
    h = (
        math.sin((x - y) / 2) ** 2
        + math.cos(x) * math.cos(y) * math.sin(math.radians(a[1] - b[1]) / 2) ** 2
    )
    return 12742000 * math.asin(min(1, math.sqrt(h)))


def point(p):
    a, b = map(float, p)
    if not (-85 <= a <= 85 and -180 <= b <= 180):
        raise ValueError("坐标超出地图范围")
    return [a, b]


class Engine:
    def __init__(self):
        self.speed = 5
        self.hz = 5
        self.pos = None
        self.route([], 1)

    def route(self, pts, laps):
        if not 1 <= laps <= 999:
            raise ValueError("圈数应在 1–999 之间")
        ps = list(map(point, pts))
        self.points = ps
        self.laps = laps
        self.ends = [0.0]
        for a, b in zip(ps, ps[1:]):
            self.ends.append(self.ends[-1] + distance(a, b))
        self.length = self.ends[-1]
        self.total = self.length * laps
        self.meters = self.elapsed = 0.0
        self.state = "idle"
        self.direction = None

    def at(self, s):
        if s >= self.total:
            return self.points[-1]
        s %= self.length
        i = bisect.bisect_right(self.ends, s) - 1
        k = (s - self.ends[i]) / (self.ends[i + 1] - self.ends[i])
        a, b = self.points[i : i + 2]
        return [
            a[0] + k * (b[0] - a[0]),
            (a[1] + k * ((b[1] - a[1] + 180) % 360 - 180) + 180) % 360 - 180,
        ]

    def start(self):
        if self.length < 0.1:
            raise ValueError("请至少选择两个不同的点")
        if self.state != "paused":
            self.meters = self.elapsed = 0.0
        self.state = "running"
        self.pos = self.at(self.meters)

    def step(self, dt):
        if self.state == "running":
            ds = min(self.speed * dt, self.total - self.meters)
            self.elapsed += ds / self.speed
            self.meters += ds
            self.pos = self.at(self.meters)
            if self.meters >= self.total:
                self.state = "done"
        elif self.state == "manual":
            a, b = self.pos
            y, x = self.direction
            d = math.degrees(self.speed * dt / 6371000) / math.hypot(x, y)
            self.pos = point(
                [a + y * d, (b + x * d / math.cos(math.radians(a)) + 180) % 360 - 180]
            )
            self.elapsed += dt
            self.meters += dt * self.speed
