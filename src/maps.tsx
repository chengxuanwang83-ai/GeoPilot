import React, { useEffect, useState, useRef } from "react";
import L from "leaflet";
import { X, RefreshCw, FolderOpen } from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";

type Archive = {
  tiles: Map<string, Blob>;
  name: string;
  center: L.LatLngTuple;
  zoom: number;
};
const names = [
  "标准街道 · OSM",
  "矢量街道 · OpenFreeMap",
  "浅色 · OpenFreeMap",
  "离线 XYZ",
  "纯网格",
];
const attribution =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap contributors</a>';
async function offlineStore(
  value?: Archive | null,
): Promise<Archive | undefined> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("geopilot-local-maps", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("data");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction(
        "data",
        value === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("data");
      const r =
        value === undefined
          ? store.get("xyz")
          : value === null
            ? store.delete("xyz")
            : store.put(value, "xyz");
      tx.oncomplete = () => {
        db.close();
        resolve(value === undefined ? r.result : undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
function indexFiles(files: FileList): Archive {
  let tiles = new Map<string, Blob>(),
    size = 0,
    zMax = -1,
    middle: L.LatLngTuple;
  for (const f of Array.from(files)) {
    const m = f.webkitRelativePath.match(
      /\/(\d+)\/(\d+)\/(\d+)\.(png|jpg|jpeg|webp)$/i,
    );
    if (!m) continue;
    const [z, x, y] = m.slice(1, 4).map(Number);
    if (z > 22 || x >= 2 ** z || y >= 2 ** z) continue;
    size += f.size;
    if (size > 128 * 1024 * 1024 || tiles.size >= 10000)
      throw Error("单次导入最多 128 MB、1 万张瓦片");
    tiles.set([z, x, y].join("/"), f.slice(0, f.size, f.type));
    if (z > zMax) {
      zMax = z;
      const p = L.CRS.EPSG3857.pointToLatLng(
        L.point((x + 0.5) * 256, (y + 0.5) * 256),
        z,
      );
      middle = [p.lat, p.lng];
    }
  }
  if (!tiles.size) throw Error("请选择含 z/x/y.png、jpg 或 webp 的 XYZ 根目录");
  return {
    tiles,
    name: files[0].webkitRelativePath.split("/")[0],
    center: middle,
    zoom: zMax,
  };
}

export default function Maps({ map: m, open, close, notify }) {
  const [source, S] = useState(() => {
    let n = Number(localStorage.baseMap);
    return names[n] ? n : 0;
  });
  const [archive, B] = useState<Archive>(),
    [auto, A] = useState(localStorage.mapAuto !== "no");
  const [status, H] = useState(""),
    [bad, E] = useState(false),
    [version, V] = useState(0);
  const picker = useRef<HTMLInputElement>(null),
    fallback = useRef(false);
  const refresh = () => {
    fallback.current = false;
    V((v) => v + 1);
  };
  function choose(i: number) {
    localStorage.baseMap = String(i);
    S(i);
    refresh();
    close();
  }
  function center(a: Archive) {
    m.setView(a.center, a.zoom, { animate: false });
  }
  useEffect(() => {
    offlineStore()
      .then(B)
      .catch(() => notify("离线存储不可用"));
  }, []);
  useEffect(() => {
    if (!m) return;
    let alive = true,
      layer: L.Layer,
      timeout,
      errors = 0;
    const pending = new Set<HTMLElement>(),
      failed = new Set<HTMLElement>();
    const jobs = new Map<HTMLElement, AbortController>();
    H("");
    E(false);
    const retry = () => {
      if (alive && source < 3) V((x) => x + 1);
    };
    window.addEventListener("online", retry);
    function fault(message: string) {
      if (!alive) return;
      if (auto && !fallback.current && source < 3) {
        fallback.current = true;
        notify("底图未加载完整，已尝试切换备用源");
        S(source === 0 ? 1 : 0);
      } else {
        E(true);
        H(message);
      }
    }
    function progress() {
      if (!alive) return;
      E(failed.size > 0);
      H(
        pending.size
          ? "加载底图 · 剩余 " + pending.size + " 块"
          : failed.size
            ? source === 3
              ? "本区域缺少离线瓦片"
              : "缺少 " + failed.size + " 块底图"
            : "",
      );
    }
    if (source === 0 || (source === 3 && archive)) {
      const grid = new L.GridLayer({
        attribution: source === 0 ? attribution : "本地 XYZ",
        keepBuffer: 3,
        updateWhenIdle: true,
        maxZoom: 22,
        maxNativeZoom: source === 0 ? 19 : archive.zoom,
      });
      (grid as any).createTile = function (c: L.Coords, done: L.DoneCallback) {
        const img = document.createElement("img");
        img.alt = "";
        const control = new AbortController();
        jobs.set(img, control);
        pending.add(img);
        progress();
        const id = [c.z, c.x, c.y].join("/");
        async function run() {
          let attempts = source === 0 ? 2 : 1;
          while (attempts-- > 0) {
            let u = "",
              timer;
            const request = new AbortController();
            const abort = () => request.abort();
            control.signal.addEventListener("abort", abort);
            try {
              let data: Blob;
              if (source === 3) data = archive.tiles.get(id);
              else {
                timer = setTimeout(abort, 9500);
                const r = await fetch(
                  "https://tile.openstreetmap.org/" + id + ".png",
                  { signal: request.signal, cache: "default" },
                );
                if (!r.ok) {
                  if (r.status < 500 || r.status === 503) attempts = 0;
                  throw Error(String(r.status));
                }
                data = await r.blob();
              }
              if (!data || !data.size) throw Error("missing");
              u = URL.createObjectURL(data);
              img.src = u;
              await img.decode();
              if (!alive || control.signal.aborted) return;
              pending.delete(img);
              progress();
              done(null, img);
              return;
            } catch {
              if (!alive || control.signal.aborted) return;
              if (attempts) {
                H("正在重试未加载的瓦片…");
                await new Promise((r) =>
                  setTimeout(r, 800 + Math.random() * 600),
                );
                if (!alive || control.signal.aborted) return;
              }
            } finally {
              clearTimeout(timer);
              if (u) URL.revokeObjectURL(u);
              control.signal.removeEventListener("abort", abort);
            }
          }
          if (!alive || control.signal.aborted) return;
          pending.delete(img);
          failed.add(img);
          progress();
          done(new Error("missing tile"), img);
          if (source === 0 && failed.size >= 2) fault("底图加载不完整");
        }
        queueMicrotask(() => {
          if (!control.signal.aborted) run();
        });
        return img;
      };
      grid.on("tileunload", ({ tile }: any) => {
        jobs.get(tile)?.abort();
        jobs.delete(tile);
        failed.delete(tile);
        pending.delete(tile);
        progress();
      });
      layer = grid.addTo(m);
    } else if (source === 1 || source === 2) {
      H("正在载入矢量底图…");
      timeout = setTimeout(() => fault("矢量底图超时"), 20000);
      import("@maplibre/maplibre-gl-leaflet")
        .then(({ maplibreGL }) => {
          if (!alive) return;
          const gl = maplibreGL({
            style:
              "https://tiles.openfreemap.org/styles/" +
              (source === 1 ? "liberty" : "positron"),
            interactive: false,
            attributionControl: {
              customAttribution:
                '<a href="https://openfreemap.org/" target="_blank">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> · ' +
                attribution,
            },
          });
          layer = gl;
          gl.addTo(m);
          const view = gl.getMaplibreMap();
          view.on("error", (ev) => {
            if (!alive) return;
            if (!view.isStyleLoaded() && !("sourceId" in ev)) {
              clearTimeout(timeout);
              fault("矢量样式加载失败");
              return;
            }
            if (!alive) return;
            E(true);
            H("部分矢量数据加载失败");
            if (++errors >= 3) fault("矢量底图不完整");
          });
          view.on("load", () => {
            clearTimeout(timeout);
            if (alive && !errors) H("");
          });
          view.on("idle", () => {
            if (alive && !errors) H("");
          });
        })
        .catch(() => fault("矢量底图不可用，请切换图源"));
    } else if (source === 3) H("请先导入 XYZ 目录");
    return () => {
      alive = false;
      clearTimeout(timeout);
      window.removeEventListener("online", retry);
      jobs.forEach((j) => j.abort());
      if (layer && m.hasLayer(layer)) {
        try {
          m.removeLayer(layer);
        } catch {}
      }
    };
  }, [m, source, archive, auto, version]);
  return (
    <>
      {status && (
        <button
          className={"map-status " + (bad ? "failed" : "")}
          onClick={refresh}
          title="重新加载当前图源"
        >
          {status}
          <RefreshCw />
        </button>
      )}
      {open && (
        <div className="pop map-menu">
          <div className="row">
            <b>选择底图</b>
            <button onClick={close} title="关闭图层">
              <X />
            </button>
          </div>
          {names.map((title, i) => (
            <button
              key={title}
              className={i === source ? "active" : ""}
              disabled={i === 3 && !archive}
              onClick={() => choose(i)}
            >
              {title}
              {i === source ? "　✓" : ""}
            </button>
          ))}
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                A(e.target.checked);
                localStorage.mapAuto = e.target.checked ? "yes" : "no";
              }}
            />{" "}
            在线底图失败时自动换源
          </label>
          <button
            onClick={() => {
              refresh();
              close();
            }}
          >
            <RefreshCw />
            重试当前图源
          </button>
          <input
            hidden
            type="file"
            ref={(el) => {
              picker.current = el;
              el?.setAttribute("webkitdirectory", "");
            }}
            onChange={async (e) => {
              const input = e.target;
              if (!input.files.length) return;
              try {
                const a = indexFiles(input.files);
                await offlineStore(a);
                B(a);
                choose(3);
                center(a);
              } catch (err) {
                notify(String(err));
              } finally {
                input.value = "";
              }
            }}
          />
          <button className="primary" onClick={() => picker.current.click()}>
            <FolderOpen />
            导入离线 XYZ 目录
          </button>
          {archive && (
            <div className="row">
              <button
                onClick={() => {
                  choose(3);
                  center(archive);
                }}
              >
                {archive.name.slice(0, 15)} · {archive.tiles.size} 张
              </button>
              <button
                onClick={async () => {
                  if (confirm("仅删除应用内的离线副本？")) {
                    await offlineStore(null);
                    B(undefined);
                    if (source === 3) choose(4);
                  }
                }}
              >
                移除
              </button>
            </div>
          )}
          <small>
            在线图按响应头缓存。离线图保存在本机，需自备 z/x/y.png
            等文件。网格和离线模式不请求在线底图。
          </small>
        </div>
      )}
    </>
  );
}
