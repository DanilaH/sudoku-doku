"""Verify the upload root, package it deterministically, verify every entry again."""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument("dist", type=Path)
parser.add_argument("output", type=Path)
parser.add_argument("--max-bytes", type=int, default=100_000_000, help="Project budget, unpacked")
args = parser.parse_args()
files = {}
if args.dist.resolve() in args.output.resolve().parents:
    raise SystemExit("Keep upload ZIP outside its payload")
for path in sorted(args.dist.rglob("*")):
    name = path.relative_to(args.dist).as_posix()
    if (path.is_symlink() or path.name.startswith(".") or "\\" in name or
            path.suffix.lower() in {".zip", ".map", ".pem", ".jks", ".apk", ".keystore"} or
            name.split("/")[0] in {"dist", "dist-yandex", "node_modules", "sdk.js"}):
        raise SystemExit("Unexpected upload entry: " + name)
    if path.is_file():
        files[name] = path
if not {"index.html", "startup.js", "icon.svg", "privacy.html"} <= files.keys():
    raise SystemExit("Missing required Yandex root file")
size = sum(p.stat().st_size for p in files.values())
if size > args.max_bytes:
    raise SystemExit(f"Unpacked size {size} exceeds {args.max_bytes} bytes")
with zipfile.ZipFile(args.output, "w") as upload:
    for name, path in files.items():
        upload.writestr(zipfile.ZipInfo(name), path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(args.output) as upload:
    if upload.namelist() != list(files) or any(upload.read(k) != v.read_bytes() for k, v in files.items()):
        raise SystemExit("Packaged files differ from tested build")
print(json.dumps(dict(fileCount=len(files), uncompressedBytes=size, bytes=args.output.stat().st_size,
                      sha256=hashlib.sha256(args.output.read_bytes()).hexdigest()), indent=2))
