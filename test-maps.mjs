import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

import assert from "node:assert/strict";
const py = spawn(".venv/Scripts/python.exe", ["-u", "backend/core.py"]);
let state = "";
let phone;
createInterface({ input: py.stdout }).on("line", (line) => (state = line));
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  console.log("browser ready");
  const p = await browser.newPage({ viewport: { width: 1150, height: 730 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", console.error);
  const failures = [];
  p.on("pageerror", (e) => failures.push(e.message));
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  let calls = 0,
    blocking = false,
    first = true;
  await p.route(/^https:/, (r) => {
    const u = r.request().url();
    if (u.includes("tile.openstreetmap.org")) {
      calls++;
      if (blocking || first) {
        first = false;
        return r.abort();
      }
      return r.fulfill({
        contentType: "image/png",
        headers: { "access-control-allow-origin": "*" },
        body: png,
      });
    }
    if (u.includes("tiles.openfreemap.org/styles/"))
      return r.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "background",
              type: "background",
              paint: { "background-color": "#00bbbb" },
            },
          ],
        },
        headers: { "access-control-allow-origin": "*" },
      });
    return r.abort();
  });
  await p.exposeFunction("exchange", (name, args) => {
    if (name === "exchange" && args?.cmd) {
      assert(!["connect", "disconnect"].includes(args.cmd.op));
      py.stdin.write(JSON.stringify(args.cmd) + "\n");
    }
    return phone ? JSON.stringify({ ...JSON.parse(state), phone }) : state;
  });
  await p.addInitScript(
    () => (window.__TAURI_INTERNALS__ = { invoke: window.exchange }),
  );
  await p.route("http://geopilot.test/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    return r.fulfill({ path: "dist" + (path === "/" ? "/index.html" : path) });
  });
  await p.goto("http://geopilot.test/", {
    timeout: 20000,
    waitUntil: "domcontentloaded",
  });
  const click = (text) => p.getByText(text, { exact: true }).last().click();
  const wait = async (fn) => {
    for (let i = 0; i < 50; i++) {
      if (fn(JSON.parse(state))) return;
      await p.waitForTimeout(80);
    }
    throw Error(state.slice(0, 180));
  };

  const menu = () => p.locator('[title="底图与离线地图"]').click();
  await p.waitForSelector(".leaflet-tile-loaded");
  await p.waitForTimeout(2100);
  assert.equal(await p.locator(".map-status").count(), 0);
  assert(calls > 1);
  console.log("partial retry OK");
  blocking = true;
  await menu();
  await click("重试当前图源");
  await p.waitForSelector(".maplibregl-canvas", { timeout: 9000 });
  await p.waitForTimeout(600);
  console.log(
    "fallback canvas OK",
    await p.locator(".map-status").allTextContents(),
  );
  assert(
    await p
      .locator(".leaflet-control-attribution")
      .getByText("OpenFreeMap", { exact: true })
      .count(),
  );
  await menu();
  await click("纯网格");
  const before = calls;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "GPmap-"));
  await fs.mkdir(path.join(dir, "0", "0"), { recursive: true });
  await fs.writeFile(path.join(dir, "0", "0", "0.png"), png);
  await menu();
  await p.locator(".map-menu input[type=file]").setInputFiles(dir);
  await p.waitForSelector(".leaflet-tile-loaded");
  await p.reload();
  await p.waitForSelector(".leaflet-tile-loaded");
  assert.equal(calls, before);
  await fs.unlink(path.join(dir, "0", "0", "0.png"));
  await fs.rmdir(path.join(dir, "0", "0"));
  await fs.rmdir(path.join(dir, "0"));
  await fs.rmdir(dir);
  console.log("persistent offline OK");
  await p.locator('aside [title="清空"]').click();
  await wait((s) => s.points.length === 0);
  await p.keyboard.press("Control+z");
  await wait((s) => s.points.length > 0);
  await p.keyboard.press("Control+y");
  await wait((s) => s.points.length === 0);
  assert.deepEqual(failures, []);
  console.log("undo redo OK");
} finally {
  py.stdin.end();
  await browser.close();
}
