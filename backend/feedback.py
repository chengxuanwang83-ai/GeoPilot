"""Opt-in LAN receiver. Only accepts fresh AEAD-protected location reports."""

import asyncio, ipaddress, json, math, secrets, socket, time
from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
from engine import point


def local_ips():
    try:
        ips = socket.gethostbyname_ex(socket.gethostname())[2]
    except OSError:
        ips = []
    return sorted(
        set(
            ip
            for ip in ips
            if any(
                ipaddress.ip_address(ip) in ipaddress.ip_network(n)
                for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
            )
        ),
        key=lambda x: (not x.startswith("192.168."), x),
    )


class Receiver:
    def __init__(self):
        self.ips = local_ips()
        self.server = None
        self.pending = set()
        self.reset()

    def reset(self):
        self.sample = None
        self.key = None
        self.url = None
        self.expires = 0
        self.challenges = {}

    def stop(self):
        if self.server:
            self.server.close()
        self.server = None
        for task in list(self.pending):
            task.cancel()
        self.reset()

    async def start(self, ip):
        self.stop()
        if ip not in self.ips:
            raise ValueError("请选择本机局域网地址")
        self.server = await asyncio.start_server(
            self.handle, ip, 0, limit=4096, backlog=8
        )
        self.key = secrets.token_bytes(32)
        self.expires = time.monotonic() + 600
        port = self.server.sockets[0].getsockname()[1]
        self.url = f"scriptable:///run?scriptName=GeoPilot&host={ip}:{port}&key={self.key.hex()}"

    def snapshot(self):
        now = time.monotonic()
        if self.server and now >= self.expires:
            self.stop()
        data = dict(ips=self.ips, url=self.url)
        if self.sample:
            p, acc, at = self.sample
            data.update(pos=p, accuracy=acc, age=round(now - at, 1))
        return data

    async def handle(self, r, w):
        t = asyncio.current_task()
        if not self.server or len(self.pending) >= 12:
            w.close()
            return
        self.pending.add(t)
        try:
            async with asyncio.timeout(4):
                header = (await r.readuntil(b"\r\n\r\n")).decode("latin1").split("\r\n")
                method, path, _ = header[0].split()
                headers = {
                    k.lower(): v.strip()
                    for k, v in (
                        line.split(":", 1) for line in header[1:] if ":" in line
                    )
                }
                now = time.monotonic()
                if not self.key or now >= self.expires or "origin" in headers:
                    return
                if method == "GET" and path == "/challenge":
                    self.challenges = {
                        k: v for k, v in self.challenges.items() if now - v < 10
                    }
                    if len(self.challenges) >= 32:
                        return
                    nonce = secrets.token_hex(12)
                    self.challenges[nonce] = now
                    result = nonce
                elif method == "POST" and path == "/fix":
                    n = int(headers.get("content-length", 0))
                    if not 24 < n <= 1024:
                        return
                    raw = (await r.readexactly(n)).decode("ascii")
                    token = raw[:24]
                    issue = self.challenges.pop(token, None)
                    if issue is None or time.monotonic() - issue > 10:
                        return
                    data = ChaCha20Poly1305(self.key).decrypt(
                        bytes.fromhex(raw[24:48]),
                        bytes.fromhex(raw[48:]),
                        bytes.fromhex(token),
                    )
                    lat, lon, acc = json.loads(data)
                    p = point([lat, lon])
                    if acc is not None and (
                        not math.isfinite(acc) or not 0 <= acc <= 100000
                    ):
                        acc = None
                    if self.sample and issue <= self.sample[2]:
                        return
                    self.sample = (p, acc, issue)
                    self.expires = time.monotonic() + 600
                    result = "ok"
                else:
                    return
                w.write(
                    f"HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: {len(result)}\r\n\r\n{result}".encode()
                )
                await w.drain()
        except Exception:
            pass
        finally:
            self.pending.discard(t)
            w.close()
