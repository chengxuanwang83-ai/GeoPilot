<img src="src/mark.svg" width="68" alt="GeoPilot">

# GeoPilot · iOS 虚拟定位与运动轨迹模拟

[English](README.en.md) · [校园跑路线模拟教程](docs/campus.md) · [使用与排错](docs/guide.md) · [版本记录](CHANGELOG.md)

在 Windows 上画一条路线，用方向键移动，或导入 GPX 回放。GeoPilot 支持在电脑里预演，也可以通过 USB 连接开启开发者模式的 iPhone，测试自己的定位应用。

**v0.1.0-beta.3 · Windows x64 · 预编译测试版**。界面为中文。首次启动使用虚拟设备，不会自动修改手机定位。提供免配置安装版与便携版，也支持从源码自行构建。

![虚拟设备在巴黎示例地图上编辑一条椭圆路线](docs/preview.png)

*示例坐标由程序生成，不是真实行程。底图由 [OpenFreeMap](https://openfreemap.org/) 和 [OpenMapTiles](https://openmaptiles.org/) 提供，地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。*

## 下载与安装（Windows x64）

前往 [v0.1.0-beta.3 发布页](https://github.com/chengxuanwang83-ai/GeoPilot/releases/tag/v0.1.0-beta.3) 或直接下载以下文件：

- **安装版（推荐）**：[GeoPilot-0.1.0-beta.3-win-x64-setup.exe](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/GeoPilot-0.1.0-beta.3-win-x64-setup.exe) — 当前用户安装，自动创建开始菜单快捷方式，可在「Windows 设置 → 应用」中卸载。
- **便携版**：[GeoPilot-0.1.0-beta.3-win-x64-portable.zip](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/GeoPilot-0.1.0-beta.3-win-x64-portable.zip) — 解压到短路径后，双击 `GeoPilot.exe` 运行。
- **校验文件**：[SHA256SUMS.txt](https://github.com/chengxuanwang83-ai/GeoPilot/releases/download/v0.1.0-beta.3/SHA256SUMS.txt)

无需另装 Python、Node.js 或 Rust，仅需 Windows x64 与 Microsoft Edge WebView2 运行时。安装包未做商业代码签名，如遇 Windows SmartScreen 提示，请核对 SHA256 校验值后决定是否运行。

## 从源码启动

准备 Windows x64、Python 3.12、Node.js 22.12+、Rust stable MSVC、Visual Studio C++ 构建工具、Windows SDK 和 WebView2。在 PowerShell 中运行以下命令。

```powershell
git clone https://github.com/chengxuanwang83-ai/GeoPilot.git
Set-Location GeoPilot
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-lock.txt
npm ci
npm run build
.\src-tauri\target\debug\geopilot.exe
```

保留源码目录、虚拟环境和编译产物的相对位置。第一次构建需要联网下载依赖。只想看路线效果，可以先跳过 iPhone 设置。如需从源码打包安装版或便携版，见 [packaging/README.md](packaging/README.md)。

## 第一次试用

1. **路线**　点击「开始运动」，观察绿点、累计距离和时间。暂停后可以调速再继续，方块按钮停止并重置进度。
2. **定点**　在地图上选点，或输入 WGS-84 纬度、经度。橙点代表目标，点击「设置定位」才会发送。
3. **摇杆**　选好起点，按住方向键或 WASD，组合两键可斜移。松开或切出窗口会停止。
4. **画自己的路线**　清空示例后在地图上加点，点击线段插点，拖动调整，右键删除。Ctrl+Z 撤销，Ctrl+Y 重做。书签保存到本机，也可导出 GPX。

![虚拟设备实录，纯网格下开始、暂停、继续，画面加速](docs/route.gif)

## 真机与隐私

真机模式需要 Apple 设备通信组件、数据线、信任配对和开发者模式。先点顶部诊断，再选择「虚拟设备 → 连接 iPhone」。建立隧道时，Windows 会为 Python 助手请求管理员权限。请只在自己信任的代码和设备上运行。

**停止运动会保留模拟位置。** 断开前点「请求恢复真实定位」，在手机地图确认。异常退出或拔线后无法保证恢复。模拟坐标可能影响多个应用，手机上报点也可能包含模拟值。

在线地图会向图源请求当前视野，提交地名会访问 Nominatim。只在本机处理坐标时可使用纯网格或自备 XYZ 底图，并避免提交地名。可选的 Scriptable 回传默认关闭。不要公开自己的路线、配对二维码或带位置的截图。

适用于校园地图开发、虚拟校园跑路线预演、GPS 轨迹回放和定位功能测试。请遵守学校和应用规则，不要把模拟数据当作真实运动记录。

## 开发与许可

前端使用 React、Leaflet 和 MapLibre，Tauri 负责窗口与进程通信，Python 维护运动状态并通过 pymobiledevice3 与设备通信。测试命令和已知限制见[使用指南](docs/guide.md)。

由 [chengxuanwang83-ai](https://github.com/chengxuanwang83-ai) 维护。原创代码采用 [GPL-3.0-or-later](LICENSE)。坐标转换模块保留 MPL-2.0。感谢 [iOSRealRun-cli-17](https://github.com/iOSRealRun/iOSRealRun-cli-17) 与 [pymobiledevice3](https://github.com/doronz88/pymobiledevice3)。详见[第三方说明](NOTICE.md)。
