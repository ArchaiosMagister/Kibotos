#!/usr/bin/env python3
"""Build a deterministic, allowlisted test bundle; never deploy or read user data."""
import argparse
import hashlib
import json
import re
import struct
import zlib
import subprocess
from pathlib import Path, PurePosixPath
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
FIXED_TIME = (2026, 12, 14, 0, 0, 0)
ALLOWED_ROOT = {"index.html", "styles.css", "sw.js", "manifest.webmanifest", "icon.svg"}
ALLOWED_FOLDERS = {
    "src": {".mjs"},
    "library": {".xml"},
    "fonts": {".woff2", ".txt"},
    "icons": {".png"},
    "vendor": {".js", ".txt"},
    "docs": {".md"},
    "data": {".json"},
}

def require(condition, message):
    if not condition:
        raise SystemExit(message)

def git(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])

def digest(raw):
    return hashlib.sha256(raw).hexdigest()

def from_commit(path):
    raw = git("show", "HEAD:" + path)
    local = ROOT / path
    require(local.is_file() and not local.is_symlink() and local.resolve().is_relative_to(ROOT),
            "Not a regular release file: " + path)
    require(local.read_bytes() == raw, "Working tree differs from HEAD: " + path)
    return raw

LEXICON_RUNTIME = {
    "lexicon-core/eulexis-data.mjs",
    "lexicon-core/eulexis-pack-pin.mjs",
    "lexicon-core/eulexis-worker.mjs",
    "lexicon-core/lexicon-greek-tags.mjs",
    "lexicon-core/lexicon-storage.mjs",
    "lexicon-core/vendor/eulexis/GPL-3.txt",
    "lexicon-core/vendor/eulexis/PROVENANCE.md",
    "lexicon-core/vendor/eulexis/greek-tagged.js",
    "lexicon-core/vendor/eulexis/greek.js",
    "lexicon-core/vendor/eulexis/source-manifest.json",
}

def allowed(path):
    p = PurePosixPath(path)
    if p.is_absolute() or str(p) != path or ".." in p.parts or not p.parts:
        return False
    if len(p.parts) == 1:
        return path in ALLOWED_ROOT
    if path in LEXICON_RUNTIME:
        return True
    if path == "docs/FUENTES-Y-PRIVACIDAD.md":
        return True
    if p.parts[0] == "docs":
        return False
    return p.parts[0] in ALLOWED_FOLDERS and p.suffix in ALLOWED_FOLDERS[p.parts[0]]

def build(output):
    sha = git("rev-parse", "HEAD").decode().strip()
    require(bool(re.fullmatch(r"[a-f0-9]{40}", sha)), "Invalid source commit")
    version = json.loads(from_commit("package.json"))["version"]
    require(bool(re.fullmatch(r"1\.0\.0-rc\.[1-9][0-9]*", version)), "Not a test candidate version")
    inventory = json.loads(from_commit("data/release-files.json"))
    require(inventory.get("schema") == "kibotos-release-files/v1", "Invalid allowlist")
    files = inventory["files"]
    require(files == sorted(set(files)) and all(allowed(p) for p in files), "Unsafe allowlist")
    require(LEXICON_RUNTIME <= set(files), "Incomplete local Lexicon runtime or notices")
    worker = from_commit("sw.js").decode("utf-8")
    match = re.search(r"FILES=(\[[^\n]*?\]);", worker)
    require(match is not None, "Missing precache declaration")
    cache = json.loads(match.group(1).replace("'", '"'))
    require(len(cache) == len(set(cache)) and "./" in cache, "Invalid precache paths")
    require(set(cache) - {"./"} <= set(files), "Precache resource missing from release")
    require(set(files) == (set(cache) - {"./"}) | {"sw.js"} | {p for p in files if p.startswith("library/") and p.endswith(".xml")}, "Unexpected non-precache release file")
    tracked = set(git("ls-files", "-z").decode("utf-8").split("\0"))
    for prefix in ("src/", "library/"):
        require({p for p in tracked if p.startswith(prefix) and p.endswith((".mjs", ".xml"))} <= set(files),
                "Runtime file missing from allowlist: " + prefix)
    entries = {"site/" + p: from_commit(p) for p in files}
    require(version in entries["site/index.html"].decode("utf-8"), "Version footer mismatch")
    catalog = json.loads(entries["site/data/catalog.json"])
    require({w["local"] for w in catalog if w.get("local")} <= set(files), "Local edition not included")
    require(len(catalog) == 37 and sum(bool(w.get("local")) for w in catalog) == 6, "Unexpected catalog scope")
    # Require explicit source references and locally included legal notices.
    for p in ("vendor/THIRD-PARTY-NOTICES.txt", "fonts/OFL.txt", "docs/FUENTES-Y-PRIVACIDAD.md"):
        require("site/" + p in entries, "Missing third-party/privacy notice")
    # Actual decoded PNGs, not just filenames in a manifest.
    for p, n in {"icons/apple-touch-icon.png": 180, "icons/icon-192.png": 192,
                 "icons/icon-512.png": 512, "icons/favicon-48.png": 48}.items():
        raw = entries["site/" + p]
        require(raw[:8] == b"\x89PNG\r\n\x1a\n", "Invalid PNG signature: " + p)
        offset, dimensions, image_data, complete = 8, None, bytearray(), False
        while offset + 12 <= len(raw):
            size = struct.unpack_from(">I", raw, offset)[0]
            kind = raw[offset + 4:offset + 8]
            data = raw[offset + 8:offset + 8 + size]
            end = offset + 12 + size
            require(end <= len(raw), "Truncated PNG: " + p)
            require(zlib.crc32(kind + data) == struct.unpack_from(">I", raw, end - 4)[0],
                    "PNG CRC mismatch: " + p)
            if kind == b"IHDR":
                dimensions = struct.unpack(">IIBBBBB", data)
            elif kind == b"IDAT":
                image_data.extend(data)
            elif kind == b"IEND":
                complete = True
                require(end == len(raw), "Trailing PNG data: " + p)
                break
            offset = end
        require(complete and dimensions == (n, n, 8, 3, 0, 0, 0),
                "Incorrect icon dimensions or format: " + p)
        pixels = zlib.decompress(image_data)
        require(len(pixels) == n * (n + 1), "Incorrect decoded PNG size: " + p)
    entries["PRUEBA-CANDIDATO.md"] = from_commit("docs/PRUEBA-CANDIDATO.md")
    manifest = {
        "schema": "kibotos-candidate/v1",
        "version": version,
        "commit": sha,
        "files": [
            {"path": p, "bytes": len(raw), "sha256": digest(raw)}
            for p, raw in sorted(entries.items())
        ],
    }
    manifest_raw = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()
    entries["MANIFEST.json"] = manifest_raw
    output.mkdir(parents=True, exist_ok=True)
    name = "Kibotos-" + version + "-" + sha[:12] + ".zip"
    target = output / name
    with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=9) as z:
        for path, raw in sorted(entries.items()):
            info = ZipInfo(path, FIXED_TIME)
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, raw, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as z:
        require(z.testzip() is None, "Corrupt candidate ZIP")
        require(z.namelist() == sorted(entries), "Unexpected ZIP entries")
        actual = json.loads(z.read("MANIFEST.json"))
        require(actual == manifest, "Manifest mismatch")
        for entry in actual["files"]:
            raw = z.read(entry["path"])
            require(len(raw) == entry["bytes"] and digest(raw) == entry["sha256"],
                    "Digest mismatch: " + entry["path"])
    sha256 = digest(target.read_bytes())
    (output / (name + ".sha256")).write_text(sha256 + "  " + name + "\n", encoding="ascii")
    print(json.dumps({"zip": name, "version": version, "commit": sha, "files": len(files),
                      "bytes": target.stat().st_size, "sha256": sha256}, indent=2))

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    build(args.output)
