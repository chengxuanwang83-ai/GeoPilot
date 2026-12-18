import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const py = spawn(
  ".venv/Scripts/python.exe",
  [
    "-u",
    "-c",
    `
import sys,asyncio,json
sys.path.insert(0,'backend')
from feedback import Receiver
async def run():
 f=Receiver()
 f.ips=['127.0.0.1']
 await f.start(f.ips[0])
 print(f.url)
 for i in range(100):
  await asyncio.sleep(.05)
  if f.sample:break
 print(json.dumps(f.snapshot().get('pos')))
 await asyncio.sleep(.5)
 f.stop()
 assert not f.snapshot()['url'] and not f.sample
asyncio.run(run())
`,
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
const out = createInterface({ input: py.stdout })[Symbol.asyncIterator]();
const { host, key } = Object.fromEntries(
  new URL((await out.next()).value).searchParams,
);
let packet;
class Request {
  constructor(url) {
    this.url = url.replace("192.168.1.2:5000", host);
  }
  async loadString() {
    if (this.body) packet = this.body;
    return (
      await fetch(this.url, {
        method: this.method,
        body: this.body,
        headers: this.headers,
      })
    ).text();
  }
}
const mock = {
  args: { queryParameters: { host: "192.168.1.2:5000", key } },
  Alert: class {
    addAction() {}
    addCancelAction() {}
    async presentAlert() {
      return 0;
    }
  },
  Request,
  Location: {
    setAccuracyToBest() {},
    async current() {
      return {
        latitude: 48.858345,
        longitude: 2.294456,
        horizontalAccuracy: 4,
      };
    },
  },
  UUID: { string: randomUUID },
  Timer: {
    schedule() {
      throw Error("one sample");
    },
  },
};
const js = readFileSync("GeoPilot.js", "utf8");
await assert.rejects(
  runInNewContext("(async()=>{" + js + "})()", mock),
  /one sample/,
);
assert(!packet.includes("48.858345"));
const fix = JSON.parse((await out.next()).value);
assert.deepEqual(fix, [48.858345, 2.294456]);
await assert.rejects(
  fetch("http://" + host + "/fix", { method: "POST", body: packet }),
);
console.log(
  "PASS Scriptable mock → encrypted loopback → decoded coordinates; replay refused",
);
