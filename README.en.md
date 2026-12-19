# GeoPilot

[中文](README.md) · [Release notes](CHANGELOG.md) · [Licensing](NOTICE.md)

A Windows desktop route editor and iOS location simulator. Draw a path, replay GPX files, or steer a virtual device with the arrow keys. USB mode lets you test location behavior on your own development iPhone. The interface is in Chinese.

![Generated route on a map of Paris](docs/preview.png)

Map by [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Download (Windows x64)

Download prebuilt packages from the [v0.1.0-beta.3 release](https://github.com/chengxuanwang83-ai/GeoPilot/releases/tag/v0.1.0-beta.3):

- Installer: [GeoPilot-0.1.0-beta.3-win-x64-setup.exe](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/GeoPilot-0.1.0-beta.3-win-x64-setup.exe) (per-user install, Start Menu shortcut, uninstall via Windows Settings)
- Portable ZIP: [GeoPilot-0.1.0-beta.3-win-x64-portable.zip](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/GeoPilot-0.1.0-beta.3-win-x64-portable.zip) (extract to a short path and run `GeoPilot.exe`)
- Checksums: [SHA256SUMS.txt](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/SHA256SUMS.txt)

No separate Python, Node.js, or Rust installation is required (only Windows x64 and Microsoft Edge WebView2 Runtime). Binaries are unsigned; verify SHA256 before running. See [packaging/README.md](packaging/README.md) for reproducible packaging steps.

## Build from source

Use x64 Windows, Python 3.12, Node.js 22.12 or newer, Rust stable MSVC, Visual Studio C++ Build Tools, the Windows SDK and WebView2.

```powershell
git clone https://github.com/chengxuanwang83-ai/GeoPilot.git
Set-Location GeoPilot
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
npm ci
npm run build
.\src-tauri\target\debug\geopilot.exe
```

Keep the build output within this tree. Start with the virtual device (虚拟设备). Select 路线 for route playback, 定点 for a fixed coordinate, or 摇杆 for arrow keys and WASD. The sample ellipse is synthetic. Use the layers button to select a grid or import a local XYZ directory. GPX uses WGS-84, legacy TXT input assumes BD-09.

## Device testing

For USB mode, install Apple device support, unlock and pair the iPhone, and enable Developer Mode. Click 虚拟设备 and then 连接 iPhone. The tunnel helper requests Windows elevation. Review the source and dependencies before granting it. Stopping playback retains the simulated point. Click 请求恢复真实定位 and verify on the phone before disconnecting. Recovery cannot be guaranteed after a crash or cable removal.

Online maps request visible tiles. Place searches go to Nominatim. The optional Scriptable receiver listens only when enabled on a selected LAN interface. A phone report can reflect simulation and is not independent GPS ground truth. Keep pairing codes and private routes out of bug reports. Use only authorized test devices and respect applicable app and campus rules.

## Tests

After building, run `npm test`, `node test.mjs`, and `node test-maps.mjs`. The browser tests need Microsoft Edge. Run `npm run phone` before `node test-phone.mjs`. These checks do not validate live iOS location behavior.

Original work is licensed under GPL-3.0-or-later. The adapted coordinate conversion module retains its MPL-2.0 license.
