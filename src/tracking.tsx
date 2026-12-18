import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import QRCode from "qrcode";
import { Crosshair, Smartphone, Radio, X, LocateFixed } from "lucide-react";
type P = [number, number];
const coord = (p: P) => p?.map((n) => n.toFixed(6)).join(", ") || "—";
export default function Tracking({ s, map, send, mini }) {
  const [open, O] = useState(false),
    [ip, I] = useState(""),
    [qr, Q] = useState(""),
    [follow, F] = useState(""),
    [reveal, R] = useState(false);
  const f = s.phone || { ips: [] },
    p: P = f.pos,
    g: P = s.last;
  const stale = f.age > 10,
    fresh = p && !stale;
  const diff = fresh && g ? L.latLng(p).distanceTo(g) : null;
  const group = useRef<L.LayerGroup>(null);
  const target = follow === "phone" ? fresh && p : follow === "pc" ? g : null;
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const stop = () => F("");
    m.on("dragstart", stop);
    return () => {
      m.off("dragstart", stop);
    };
  }, [map.current]);
  useEffect(() => {
    if (target && map.current && !mini)
      map.current.panTo(target, { animate: false });
  }, [follow, target?.toString(), mini]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    let layer = (group.current ??= L.layerGroup().addTo(m));
    layer.clearLayers();
    if (!p) return;
    const color = stale ? "#718192" : "#125bff";
    if (fresh && f.accuracy > 0)
      L.circle(p, {
        radius: f.accuracy,
        color,
        weight: 1,
        fillOpacity: 0.09,
        interactive: false,
      }).addTo(layer);
    if (g && fresh)
      L.polyline([g, p], {
        color: "#7450dc",
        dashArray: "5 6",
        weight: 3,
        interactive: false,
      }).addTo(layer);
    L.circleMarker(p, {
      radius: 14,
      color,
      weight: 4,
      fillOpacity: 0.14,
      pane: "tooltipPane",
      interactive: false,
    }).addTo(layer);
    L.circleMarker(p, {
      radius: 4,
      color: "white",
      weight: 1,
      fillColor: color,
      fillOpacity: 1,
      pane: "tooltipPane",
      interactive: false,
    }).addTo(layer);
  }, [p?.toString(), g?.toString(), stale, f.accuracy]);
  useEffect(() => {
    Q("");
    if (!f.url) {
      R(false);
      return;
    }
    let live = true;
    QRCode.toDataURL(f.url, { margin: 3, width: 224 }).then((u) => {
      if (live) Q(u);
    });
    return () => {
      live = false;
    };
  }, [f.url]);
  function frame() {
    F("");
    const ps = [g, p].filter(Boolean);
    if (ps.length)
      map.current.fitBounds(L.latLngBounds(ps), {
        maxZoom: 18,
        paddingTopLeft: [60, 105],
        paddingBottomRight: [60, 180],
      });
  }
  function track(name) {
    F(follow === name ? "" : name);
  }
  return (
    <>
      <button
        className={"tracking-btn " + (fresh ? "online" : "")}
        onClick={() => O(!open)}
      >
        <Radio />
        {fresh
          ? "回传中"
          : stale
            ? "回传过期"
            : f.url
              ? "等待手机"
              : "手机回传"}
      </button>
      {(g || f.url) && (
        <div className="tracking">
          <div className="row">
            <b>实时位置</b>
            <button title="同时查看两点" disabled={!p && !g} onClick={frame}>
              <Crosshair />
              {diff === null
                ? "查看位置"
                : (diff >= 1000
                    ? (diff / 1000).toFixed(2) + " km"
                    : diff.toFixed(1) + " m") + " 偏差"}
            </button>
          </div>
          <div className="row">
            <span>
              <em />
              {s.real ? "电脑已发送" : "虚拟发送"}
            </span>
            <code>{coord(g)}</code>
            <button
              disabled={!g}
              className={follow === "pc" ? "active" : ""}
              onClick={() => track("pc")}
              title="跟随电脑发送位置"
            >
              <LocateFixed />
            </button>
          </div>
          <div className="row">
            <span>
              <em className={stale ? "old" : "phone"} />
              手机上报
            </span>
            <code>{p ? coord(p) : f.url ? "等待首个坐标" : "未开启"}</code>
            <button
              disabled={!fresh}
              className={follow === "phone" ? "active" : ""}
              title="跟随手机"
              onClick={() => track("phone")}
            >
              <LocateFixed />
            </button>
          </div>
          {p && (
            <small>
              {stale ? "已过期 · " : ""}
              {Math.floor(f.age)} 秒前收到{" "}
              {f.accuracy != null
                ? " · 精度 ±" + Math.round(f.accuracy) + " m"
                : ""}{" "}
              · 系统值可能为模拟位置
            </small>
          )}
        </div>
      )}
      {open && (
        <div className="pair pop">
          <div className="row">
            <b>
              <Smartphone /> iPhone 位置回传
            </b>
            <button onClick={() => O(false)}>
              <X />
            </button>
          </div>
          <p>
            手机和电脑接入同一可信局域网。将项目里的 GeoPilot.js 复制到 iPhone
            的 Scriptable，新建并命名为 GeoPilot。
          </p>
          {!f.url ? (
            <>
              <select
                value={ip || f.ips[0]}
                onChange={(e) => I(e.target.value)}
              >
                {f.ips.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              <button
                className="primary"
                disabled={!f.ips.length}
                onClick={() => send("listen", ip || f.ips[0])}
              >
                {f.ips.length ? "开启局域网回传" : "未找到局域网地址"}
              </button>
            </>
          ) : (
            <>
              {(!p || reveal) && qr ? (
                <>
                  <img width="200" src={qr} />
                  <small>
                    用 iPhone
                    相机扫码，确认运行并允许定位及本地网络。二维码包含会话密钥，请勿分享。
                  </small>
                </>
              ) : (
                <button onClick={() => R(true)}>显示配对码</button>
              )}
              <button
                className="primary"
                onClick={() => {
                  send("unlisten");
                  F("");
                  O(false);
                }}
              >
                停止回传并清除上报点
              </button>
            </>
          )}
          <small>
            坐标加密直传。请保持脚本在前台，10
            分钟无数据将关闭接收。手机系统可能返回模拟定位。在线地图会请求视野对应的瓦片。
          </small>
        </div>
      )}
    </>
  );
}
