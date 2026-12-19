# GeoPilot v0.1.0-beta.3

修复混合 GPX 文件将独立标记计入路线里程的问题。优先使用轨迹点（trkpt），其次使用路线点（rtept）。独立标记（wpt）在地图上用紫色显示，仅含标记的文件仍可按原方式导入。标记不会随轨迹导出。此前导入的错误路线请从原始 GPX 重新导入。

Fix inflated distances in mixed GPX files. Track points take precedence over route points. Standalone waypoints appear as separate markers. Waypoint-only imports retain the previous behavior.

# GeoPilot v0.1.0-beta.2

首个包含预编译安装包的 Windows x64 测试版，解压或安装后即可运行，默认使用虚拟设备。

- 新增 Windows x64 便携版压缩包与当前用户 NSIS 安装包，内置官方 Python 3.12.10 嵌入式运行环境、依赖及 `ThirdPartyNotices.txt`。
- 优化 Release 构建配置（开启 `strip = true` 与 `opt-level = 1`），并在启动 Python 时传入 `-B` 以避免生成 `.pyc` 字节码缓存。
- 提供可复现的打包脚本（`packaging/`）并在首页补充中文下载入口与 SHA256 校验说明。

Second beta release adding prebuilt Windows x64 portable ZIP and per-user NSIS installer packages bundling the official Python 3.12.10 embeddable runtime and `ThirdPartyNotices.txt`, release binary stripping, `-B` bytecode suppression, reproducible packaging scripts under `packaging/`, and direct download links in the README.

# GeoPilot v0.1.0-beta.1

首个公开源码测试版。Windows x64，中文界面，支持虚拟设备预演。请先阅读 [README](README.md) 再连接手机。

- 定点、路线及方向键与 WASD 控制，支持组合斜移和失焦停止。
- GPX 导入导出、旧版 TXT 导入、路线插点与撤销重做。
- OpenStreetMap 和 OpenFreeMap 在线底图、自动换源、纯网格与自备离线 XYZ。
- USB 通信诊断、独立隧道助手和可选的 Scriptable 位置回传。

本版只发布源码。不同 iPhone 和 Windows 配置仍需验证。断线后可能需要手动恢复定位。手机回传不保证固定频率。

First public source beta. Includes a Windows route editor, virtual playback, USB development-device support and optional phone feedback. No signed binaries are included. See the [English guide](README.en.md).
