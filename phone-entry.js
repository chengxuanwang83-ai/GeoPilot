import { chacha20poly1305 } from "@noble/ciphers/chacha";
import { hexToBytes, bytesToHex } from "@noble/ciphers/utils";
export async function report() {
  const { host, key } = args.queryParameters;
  if (
    !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+:\d+$/.test(host) ||
    !/^[0-9a-f]{64}$/.test(key)
  )
    throw Error("请扫描 GeoPilot 回传二维码启动");
  const dialog = new Alert();
  dialog.title = "共享系统定位？";
  dialog.message =
    "仅向 " +
    host +
    " 发送定位与精度，最多 30 分钟。保持前台，点击停止按钮即可结束。模拟定位也可能被上报。";
  dialog.addAction("开始回传");
  dialog.addCancelAction("取消");
  if ((await dialog.presentAlert()) !== 0) return;
  Location.setAccuracyToBest();
  const until = Date.now() + 1800000;
  while (Date.now() < until) {
    const p = await Location.current();
    const data = JSON.stringify([
      p.latitude,
      p.longitude,
      p.horizontalAccuracy ?? null,
    ]);
    const url = "http://" + host;
    const r = new Request(url + "/challenge");
    r.timeoutInterval = 5;
    const token = await r.loadString();
    if (!/^[a-f0-9]{24}$/.test(token)) throw Error("配对失败，请重新扫码");
    const nonce = UUID.string().replace(/-/g, "").slice(0, 24).toLowerCase();
    const enc = chacha20poly1305(
      hexToBytes(key),
      hexToBytes(nonce),
      hexToBytes(token),
    );
    const post = new Request(url + "/fix");
    post.method = "POST";
    post.headers = { "Content-Type": "text/plain" };
    post.body =
      token +
      nonce +
      bytesToHex(
        enc.encrypt(
          Uint8Array.from(data.split("").map((c) => c.charCodeAt(0))),
        ),
      );
    post.timeoutInterval = 5;
    if ((await post.loadString()) !== "ok") throw Error("请重新扫码连接");
    await new Promise((resolve) =>
      Timer.schedule(1000, false, () => resolve()),
    );
  }
}
