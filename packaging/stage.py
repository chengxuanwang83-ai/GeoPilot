"""Stage an isolated x64 Windows distribution from a clean checkout."""
from pathlib import Path
import hashlib, json, shutil, zipfile
from importlib.metadata import distributions

work = Path("release-work")
out = work / "GeoPilot"
runtime = out / "runtime"
site = Path(".venv/Lib/site-packages")
embed = work / "python.zip"
if hashlib.sha256(embed.read_bytes()).hexdigest() != "4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3":
    raise ValueError("Expected the official 3.12.10 Windows x64 embeddable ZIP")
out.mkdir()
(out / "backend").mkdir()
for name in "core.py device.py engine.py helper.py feedback.py convert.py places.py LICENSE".split():
    shutil.copyfile(Path("backend") / name, out / "backend" / name)
for name in "LICENSE NOTICE.md GeoPilot.js noble-LICENSE.txt requirements-lock.txt".split():
    shutil.copyfile(name, out / name)
shutil.copyfile("packaging/start.md", out / "使用说明.md")
shutil.copyfile("src-tauri/target/release/geopilot.exe", out / "GeoPilot.exe")
with zipfile.ZipFile(embed) as z:
    z.extractall(runtime)
(runtime / "python312._pth").write_text("python312.zip\n.\nLib/site-packages\n../backend\nimport site\n", "ascii")
shutil.copytree(site, runtime / "Lib/site-packages",
                ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "pip", "pip-*.dist-info"))
with (out / "ThirdPartyNotices.txt").open("w", encoding="utf8") as log:
    def notice(kind, name, version, license_id, folder):
        print(f"\n--- {kind}: {name} {version} ({license_id or 'see upstream'}) ---", file=log)
        for file in sorted(folder.iterdir()):
            if file.is_file() and file.name.lower().startswith(("license", "licence", "copying", "notice", "copyright")):
                print(file.read_text("utf8", errors="replace"), file=log)

    for dep in sorted(distributions(path=[str(site)]), key=lambda d: d.name.lower()):
        if dep.name != "pip":
            print(f"Python: {dep.name} {dep.version} https://pypi.org/project/{dep.name}/{dep.version}/", file=log)
    print("See runtime/License.txt and runtime/Lib/site-packages for bundled licenses and metadata.", file=log)
    for key, dep in json.loads(Path("package-lock.json").read_bytes())["packages"].items():
        if key and Path(key).is_dir():
            notice("npm", key.split("node_modules/")[-1], dep["version"], dep.get("license"), Path(key))
    for dep in json.loads((work / "crates.json").read_bytes())["packages"]:
        if dep["source"]:
            notice("Rust", dep["name"], dep["version"], dep["license"], Path(dep["manifest_path"]).parent)

for file in out.rglob("*"):
    if not file.is_file():
        continue
    if file.suffix.lower() in (".log", ".pyc", ".key", ".pfx") or file.name in ("HNroute.txt", "direct_url.json"):
        raise ValueError(file)
    data = file.read_bytes().lower()
    for value in (str(Path.home()), "D:\\GeoPilot\\"):
        for pattern in (value.lower(), value.lower().replace("\\", "/"), value.lower().replace("\\", "\\\\")):
            if any(pattern.encode(enc) in data for enc in ("utf8", "utf-16le")):
                raise ValueError(f"Local path in {file}")
print("Staging checks passed")
