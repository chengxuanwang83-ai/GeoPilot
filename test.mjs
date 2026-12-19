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
  await p.route("https://**", (r) => r.abort());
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
  console.log("UI loaded");
  await p.locator('[title="诊断"]').click();
  await p
    .getByText("✓ Apple 通信", { exact: true })
    .or(p.getByText("! Apple 通信", { exact: true }))
    .waitFor({ timeout: 10000 });
  await p.locator('[title="关闭诊断"]').click();
  await click("开始运动");
  await wait((s) => s.meters > 1);
  await click("暂停");
  await wait((s) => s.state === "paused");
  await p.locator("aside input[type=range]").press("ArrowRight");
  await wait((s) => s.speed === 5.1);
  await click("继续");
  await wait((s) => s.state === "running");
  await p.locator("aside [title^=停止]").click();
  await click("定点");
  assert.equal(await p.locator('[title^="停止移动"]').count(), 0);
  assert.equal(await p.locator("input[type=range]").count(), 0);
  await p.locator('header [title="置顶迷你窗"]').click();
  await p.locator(".mini").getByText("设置定位").waitFor();
  assert.equal(await p.locator('.mini [title^="停止移动"]').count(), 0);
  await p.locator('.mini [title="置顶迷你窗"]').click();
  await p.locator("form input").fill("48.858,2.294");
  await click("前往");
  await click("设置定位");
  await wait((s) => s.last?.[0] === 48.858);
  phone = {
    ips: ["192.168.1.2"],
    url:
      "scriptable:///run?scriptName=GeoPilot&host=192.168.1.2:5000&key=" +
      "1".repeat(64),
  };
  await click("等待手机");
  await p.locator(".pair img").waitFor();
  await p.locator(".pair button").first().click();
  phone = { ...phone, pos: [48.8581, 2.294], accuracy: 4, age: 1 };
  await p.getByText("11.1 m 偏差").waitFor();
  await p.locator('[title="跟随手机"]').click();
  await p.locator(".toast").evaluateAll((els) => els.forEach((e) => e.click()));
  await p.waitForTimeout(850);
  assert(
    await p
      .locator(".leaflet-tooltip-pane svg")
      .evaluate((el) => el.getBoundingClientRect().width > 500),
  );
  for (const color of ["#125bff", "#00a87b"])
    assert(
      await p
        .locator('.leaflet-tooltip-pane path[fill="' + color + '"]')
        .first()
        .isVisible(),
    );
  await p.screenshot({ path: "compare-test.png" });
  phone.age = 12;
  await p.getByText(/已过期/).waitFor();
  assert.equal(await p.getByText("11.1 m 偏差").count(), 0);
  phone = undefined;
  await click("摇杆");
  await p.locator('aside [title^="停止移动"]').waitFor();
  await p.keyboard.down("w");
  await wait((s) => s.pos[0] > 48.858);
  await p.keyboard.up("w");
  await wait((s) => s.state === "idle");
  const before = JSON.parse(state).pos;
  await p.keyboard.down("ArrowUp");
  await p.keyboard.down("ArrowRight");
  await wait((s) => s.pos[0] > before[0] && s.pos[1] > before[1]);
  assert.equal(await p.locator(".pad [aria-pressed=true]").count(), 2);
  await p.keyboard.up("ArrowUp");
  await p.waitForTimeout(200);
  const east = JSON.parse(state).pos;
  await wait((s) => s.pos[1] > east[1] && s.pos[0] === east[0]);
  await p.keyboard.down("a");
  await wait((s) => s.state === "idle");
  await p.keyboard.up("a");
  await wait((s) => s.state === "manual");
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await wait((s) => s.state === "idle");
  await p.keyboard.up("ArrowRight");
  await p.locator("form input").focus();
  assert(
    await p
      .locator("form input")
      .evaluate((el) => document.activeElement === el),
  );
  await p.keyboard.down("ArrowDown");
  await p.waitForTimeout(300);
  assert.equal(JSON.parse(state).state, "idle");
  await p.keyboard.up("ArrowDown");
  await p.locator("form input").blur();
  await p.locator(".pad button").nth(1).hover();
  await p.mouse.down();
  await wait((s) => s.state === "manual");
  await p.mouse.up();
  await wait((s) => s.state === "idle");
  await click("清除虚拟定位");
  await wait((s) => !s.last);
  await click("路线");
  await p.locator("[title=清空]").click();
  await wait((s) => !s.points.length);
  await p.getByText("0 个节点", { exact: true }).waitFor();
  await p.locator("#map").click({ position: { x: 190, y: 210 } });
  await wait((s) => s.points.length === 1);
  await p.waitForTimeout(200);
  await p.locator("#map").click({ position: { x: 230, y: 310 } });
  await wait((s) => s.length > 1);
  await p.getByText("2 个节点", { exact: true }).waitFor();
  await p.locator("#map").click({ position: { x: 210, y: 260 } });
  await wait((s) => s.points.length === 3);
  const pts = JSON.parse(state).points;
  assert(pts[0][0] > pts[1][0] && pts[1][0] > pts[2][0]);
  await p.keyboard.press("Control+z");
  await wait((s) => s.points.length === 2);

  await p.locator("input[type=file]").setInputFiles({
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      JSON.stringify([
        { lat: 30, lng: 120 },
        { lat: 30.01, lng: 120.01 },
        { lat: 30.02, lng: 120.02 },
      ]),
    ),
  });
  await wait((s) => s.points.length === 3);
  const importGPX = async (xml, lat) => {
    await p.locator("input[type=file]").setInputFiles({
      name: "mixed.gpx",
      mimeType: "application/gpx+xml",
      buffer: Buffer.from('<gpx xmlns="http://www.topografix.com/GPX/1/1">' + xml + '</gpx>'),
    });
    await wait((s) => s.points.at(-1)?.[0] === lat);
    return JSON.parse(state);
  };
  const mark = '<wpt lat="29.9" lon="120"/>';
  const planned = '<rte><rtept lat="31" lon="120"/><rtept lat="31.001" lon="120"/></rte>';
  const track = '<trk><trkseg><trkpt lat="30" lon="120"/><trkpt lat="30.001" lon="120"/></trkseg></trk>';
  const mixed = await importGPX(mark + track, 30.001);
  assert.equal(mixed.points.length, 2);
  assert(Math.abs(mixed.length - 111.195) < 0.01);
  await p.locator(".gpx-waypoint").waitFor({ state: "attached" });
  assert.equal((await importGPX(mark + planned, 31.001)).points.length, 2);
  assert.deepEqual((await importGPX(planned + track, 30.001)).points, mixed.points);
  await p.locator(".gpx-waypoint").waitFor({ state: "detached" });
  assert.deepEqual((await importGPX(mark, 29.9)).points, [[29.9, 120]]);
  console.log("PASS mixed GPX, route priority and standalone waypoints", mixed.length);
  await click("定点");
  await p.locator("form input").fill("37.444335, 282.524414");
  await click("前往");
  await p
    .locator("aside")
    .getByText("37.444335, -77.475586", { exact: true })
    .waitFor();
  await click("设置定位");
  await wait((s) => s.last && Math.abs(s.last[1] + 77.475586) < 1e-8);
  await p.waitForTimeout(450);
  await p.locator("#map").click({ position: { x: 470, y: 300 } });
  await click("设置定位");
  await wait((s) => s.last && s.last[1] > -77.475586 && s.last[1] < -77.47);
  console.log(
    "PASS diagnostics, controls, diagonal, focus, mouse, phone overlay, routes and global longitude",
  );
} finally {
  py.stdin.end();
  await browser.close();
}
