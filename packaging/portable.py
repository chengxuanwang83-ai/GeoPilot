"""Create the Windows x64 portable ZIP archive from release-work/GeoPilot."""
from pathlib import Path
import json, zipfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / "package.json").read_text("utf8"))["version"]
folder = root / "release-work" / "GeoPilot"
archive = root / "release-work" / f"GeoPilot-{version}-win-x64-portable.zip"

assert (folder / "GeoPilot.exe").is_file(), "Missing GeoPilot.exe in staged folder"

files = sorted(
    f for f in folder.rglob("*")
    if f.is_file()
)
for f in files:
    if f.suffix.lower() in (".pyc", ".log") or f.name in ("HNroute.txt", "prepared"):
        raise ValueError(f"Unexpected artifact in staged folder: {f}")

with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for f in files:
        z.write(f, f.relative_to(folder.parent))

with zipfile.ZipFile(archive, "r") as z:
    names = set(z.namelist())
    assert "GeoPilot/GeoPilot.exe" in names, "GeoPilot/GeoPilot.exe missing from archive"

print(f"Created {archive} ({archive.stat().st_size} bytes, {len(files)} files)")
