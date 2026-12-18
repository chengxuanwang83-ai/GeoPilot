# Windows x64 打包指南

普通用户请直接下载 [安装版或便携版](https://github.com/chengxuanwang83-ai/GeoPilot/releases/tag/v0.1.0-beta.2)。下面的步骤供维护者从干净的源码目录构建。

## 准备

按 [README](../README.md) 安装开发工具。使用 PowerShell 7.4+，在仓库根目录运行。安装脚本默认从 Tauri 缓存读取 NSIS 3.13。重复构建请使用新目录，stage.py 会拒绝覆盖已有的 release-work/GeoPilot。仅使用新建的虚拟环境，避免混入其他项目依赖。每步成功后再继续。

~~~powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (!(Test-Path "$env:LOCALAPPDATA/tauri/NSIS-3.13/Bin/makensis.exe")) { throw "请安装 NSIS 3.13 并核对 installer.py 中的路径" }
New-Item -ItemType Directory -Force release-work
py -3.12 -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-lock.txt
.venv/Scripts/python.exe -m pip check
npm ci
npm test
npm run phone
npm run build
~~~

## 编译和组装

npm run phone 生成 GeoPilot.js。npm run build 生成前端和调试版，打包另需下方 Release 构建。stage.py 会核对 Python 嵌入包的 SHA256，收集依赖声明并扫描个人路径。

~~~powershell
$env:RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE=/build --remap-path-prefix=$PWD=/src"
cargo build --manifest-path src-tauri/Cargo.toml --locked --release
cargo metadata --manifest-path src-tauri/Cargo.toml --locked --format-version 1 --filter-platform x86_64-pc-windows-msvc > release-work/crates.json
Invoke-WebRequest https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip -OutFile release-work/python.zip
.venv/Scripts/python.exe packaging/stage.py
.venv/Scripts/python.exe packaging/portable.py
.venv/Scripts/python.exe packaging/installer.py
~~~

## 校验与发布

~~~powershell
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$base = "GeoPilot-$version-win-x64"
@("$base-setup.exe", "$base-portable.zip") | ForEach-Object {
    $hash = (Get-FileHash "release-work/$_" -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $_"
} | Set-Content release-work/SHA256SUMS.txt -Encoding ascii
~~~

完整解压便携版，验证虚拟设备开始与停止。在独立测试账户验证安装、启动、重复安装拦截和卸载。确认包内无个人轨迹、日志或凭据。发布时只上传对应版本的安装包、便携包和 SHA256SUMS.txt。不要上传整个 release-work 目录。

## English

Run the blocks above in order from a fresh Windows x64 checkout using PowerShell 7.4 or newer. Check the NSIS path first. Build the phone script and frontend, compile the release binary, export Cargo metadata and fetch the embedded Python archive. Stage once per clean directory. Test both packages and publish only the installer, portable ZIP and checksum file.
