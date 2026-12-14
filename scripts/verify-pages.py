#!/usr/bin/env python3
"""Check the published Pages response against the exact release inventory."""
import hashlib
import json
import sys
import time
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

def main():
    manifest = json.load(open(sys.argv[1], encoding="utf-8"))
    base = sys.argv[2].rstrip("/") + "/"
    if urlsplit(base).scheme != "https" or not urlsplit(base).hostname:
        raise SystemExit("Pages did not report an HTTPS URL")
    entries = [e for e in manifest["files"] if e["path"].startswith("site/")]
    for entry in entries:
        path = entry["path"][5:]
        url = base + quote(path, safe="/") + "?release=" + manifest["commit"]
        for attempt in range(5):
            try:
                request = Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "Kibotos-release-check"})
                with urlopen(request, timeout=20) as response:
                    raw = response.read(entry["bytes"] + 1)
                    if response.status != 200:
                        raise ValueError(f"HTTP {response.status}")
                if len(raw) != entry["bytes"] or hashlib.sha256(raw).hexdigest() != entry["sha256"]:
                    raise ValueError("deployed bytes differ from release manifest")
                break
            except Exception as error:
                if attempt == 4:
                    raise SystemExit(f"Pages verification failed for {path}: {error}")
                time.sleep(3 * (attempt + 1))
        print(f"OK {path}")
    print(json.dumps({"url": base, "version": manifest["version"], "commit": manifest["commit"],
                      "verified_files": len(entries)}, ensure_ascii=False))

if __name__ == "__main__":
    main()
