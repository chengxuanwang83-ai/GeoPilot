"""Generate a per-user NSIS package with an explicit uninstaller manifest."""
from pathlib import Path
import json, os, subprocess

root = Path(__file__).resolve().parents[1]
version = json.loads((root / "package.json").read_text("utf8"))["version"]
folder = root / "release-work" / "GeoPilot"
files = sorted(
    f.relative_to(folder)
    for f in folder.rglob("*")
    if f.is_file()
    and f.name not in ("prepared", "HNroute.txt")
    and f.suffix.lower() not in (".log", ".pyc")
)
assert Path("GeoPilot.exe") in files

lines = [
    rf'''
Unicode true
Name "GeoPilot"
OutFile "GeoPilot-{version}-win-x64-setup.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\GeoPilot"
SetCompressor zlib
Icon "..\src-tauri\icons\icon.ico"
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles
Section
SetShellVarContext current
IfFileExists "$INSTDIR\*.*" occupied 0
IfFileExists "$SMPROGRAMS\GeoPilot.lnk" occupied ready
occupied:
MessageBox MB_OK "请先卸载旧版或移走已有的 GeoPilot 文件及快捷方式。" /SD IDOK
SetErrorLevel 2
Abort
ready:
'''
]

prev = None
dirs = set()
for f in files:
    assert "$" not in str(f) and '"' not in str(f)
    if f.parent != prev:
        prev = f.parent
        dirs.update(f.parents)
        out_dir = "$INSTDIR" if prev == Path(".") else f"$INSTDIR\\{prev}"
        lines.append(f'SetOutPath "{out_dir}"')
    lines.append(f'File "GeoPilot\\{f}"')

lines.append(
    rf'''
SetOutPath "$INSTDIR"
WriteUninstaller "$INSTDIR\Uninstall.exe"
CreateShortcut "$SMPROGRAMS\GeoPilot.lnk" "$INSTDIR\GeoPilot.exe"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GeoPilot" "DisplayName" "GeoPilot"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GeoPilot" "DisplayVersion" "{version}"
WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GeoPilot" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
SetShellVarContext current
Delete "$SMPROGRAMS\GeoPilot.lnk"
DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\GeoPilot"
'''
)

for f in files:
    lines.append(f'Delete "$INSTDIR\\{f}"')
for d in sorted(dirs, key=lambda p: (-len(p.parts), str(p))):
    if d.parts:
        lines.append(f'RMDir "$INSTDIR\\{d}"')
lines.extend(['Delete "$INSTDIR\\Uninstall.exe"', 'RMDir "$INSTDIR"', 'SectionEnd'])

source = folder.parent / "setup.nsi"
source.write_text("\n".join(lines), "utf-8-sig")
subprocess.run(
    [Path(os.environ["LOCALAPPDATA"]) / "tauri/NSIS-3.13/Bin/makensis.exe", "/V2", source],
    check=True,
)
