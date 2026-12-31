"""Read-only release/upgrade evidence. No signing material or SDK keys in the report."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import zipfile

APP = "ru.danilah.sudokudoku"
PREVIEW_CERT = "bd1f7fc8bb2bdad5d222e9380c81f4f7e7aa2d15c01c108782f17db3d4d1afc0"


def tool(name):
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    bundled = Path(sdk or "") / "build-tools" / "36.0.0" / name
    return str(bundled) if bundled.is_file() else shutil.which(name) or name


def require(ok, reason):
    if not ok:
        raise SystemExit(reason)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inspect(path, expected=None, dist=None):
    sha = digest(path)
    if expected is not None:
        require(sha == expected.lower(), "APK SHA-256 mismatch")
    result = subprocess.check_output([tool("apksigner"), "verify", "--print-certs", path], text=True)
    certs = re.findall(r"^Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})$", result, re.M)
    require(len(certs) == 1, "Expected one APK signer")
    info = subprocess.check_output([tool("aapt2"), "dump", "badging", path], text=True)
    match = re.search(r"package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'", info)
    require(match, "Missing Android package metadata")
    package, code, version = match.groups()
    debug = "application-debuggable" in info
    require(package in [APP, APP + ".debug", APP + ".releasecheck"], "Unexpected application ID")
    require(debug == (package == APP + ".debug"), "Unexpected debuggable flag")
    if package != APP:
        require(certs[0] == PREVIEW_CERT, "Unexpected development certificate")

    with zipfile.ZipFile(path) as apk:
        require(len(set(apk.namelist())) == len(apk.namelist()), "Duplicate entry in APK")
        prefix = "assets/public/"
        files = {s[len(prefix):] for s in apk.namelist() if s.startswith(prefix) and not s.endswith("/")}
        require({"index.html", "icon.svg"} <= files, "Web entry or launcher image missing")
        if dist:
            payload = {str(p.relative_to(dist)): p for p in dist.rglob("*") if p.is_file()}
            require("startup.js" in payload, "Startup diagnostics missing")
            # Capacitor injects Cordova compatibility stubs during sync.
            require(files - payload.keys() <= {"cordova.js", "cordova_plugins.js"}, "Unexpected packaged web file")
            for name, src in payload.items():
                require(name in files and apk.read(prefix + name) == src.read_bytes(), "Mismatch: " + name)
        return dict(package=package, versionName=version, versionCode=int(code), debuggable=debug,
                    certificateSHA256=certs[0], apkSHA256=sha, bytes=path.stat().st_size,
                    webFiles=len(files), comparedToDist=bool(dist))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("apk", type=Path)
    parser.add_argument("--sha256")
    parser.add_argument("--certificate")
    parser.add_argument("--dist", type=Path)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--previous-sha256")
    parser.add_argument("--gradle", type=Path)
    parser.add_argument("--production", action="store_true")
    args = parser.parse_args()
    current = inspect(args.apk, args.sha256, args.dist)
    if args.gradle:
        config = args.gradle.read_text()
        require(re.search(r'(?m)^\s*versionCode\s+' + str(current['versionCode']) + r'\s*$', config)
                and re.search(r'(?m)^\s*versionName\s+"' + re.escape(current['versionName']) + r'"\s*$', config),
                "Candidate version differs from Gradle")
    if args.production:
        require(current["package"] == APP and args.certificate and current["certificateSHA256"] != PREVIEW_CERT,
                "A production APK and pinned public signer fingerprint are required")
    if args.certificate:
        require(current["certificateSHA256"] == args.certificate.lower().replace(":", ""), "Unexpected signer")
    report = {"candidate": current, "source": os.getenv("GITHUB_SHA")}
    if args.previous:
        require(args.previous_sha256 and args.sha256, "Provide both expected SHA-256 values")
        old = inspect(args.previous, args.previous_sha256)
        for key in ["package", "certificateSHA256"]:
            require(current[key] == old[key], "Upgrade mismatch: " + key)
        require(current["versionCode"] > old["versionCode"], "Candidate versionCode must increase")
        report["previous"] = old
    print(json.dumps(report, ensure_ascii=False, indent=2))
