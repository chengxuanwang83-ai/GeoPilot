import asyncio, json, time, urllib.parse, urllib.request, os
from engine import point


class Places:
    def __init__(self):
        self.cache = {}
        self.last = -100
        self.url = os.getenv(
            "GEOPILOT_SEARCH_URL", "https://nominatim.openstreetmap.org/search"
        )

    def request(self, q):
        params = urllib.parse.urlencode(
            {"format": "jsonv2", "q": q, "limit": 5, "accept-language": "zh-CN,en"}
        )
        req = urllib.request.Request(
            self.url + "?" + params,
            headers={"User-Agent": "GeoPilot-Windows/0.2 (local.geopilot.desktop)"},
        )
        with urllib.request.urlopen(req, timeout=8) as r:
            rows = json.loads(r.read(512000))
        return [
            {"name": str(d["display_name"])[:220], "p": point([d["lat"], d["lon"]])}
            for d in rows[:5]
        ]

    async def search(self, q):
        if q in self.cache:
            return self.cache[q]
        if time.monotonic() - self.last < 1.1:
            raise ValueError("请稍后再搜索")
        if not 1 <= len(q) <= 150:
            raise ValueError("请输入简短的地名")
        self.last = time.monotonic()
        try:
            result = await asyncio.wait_for(asyncio.to_thread(self.request, q), 11)
        except Exception:
            raise ValueError(
                "地点服务暂时不可用，仍可输入经纬度或在地图上选点"
            ) from None
        if len(self.cache) >= 100:
            self.cache.pop(next(iter(self.cache)))
        self.cache[q] = result
        return result
