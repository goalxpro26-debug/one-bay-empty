#!/usr/bin/env python3
"""One Bay Empty (Game 37) - GameDistribution pack.

Zips the HTML5 bundle folder contents into
dist/gd-upload/OneBayEmpty-gd-upload.zip with index.html at
the zip root (verified with testzip; .gitattributes excluded),
prints the byte size and entry count, then scans every
dist/gd-upload/*.txt listing-copy file: prints char counts, fails
on any em dash or en dash, and fails when description.txt or
instructions.txt is missing or outside 200-500 chars
(description-long.txt is dash-scanned only, no length limit).
Usage: python3 tools/pack_gd_upload.py
"""
import glob
import os
import sys
import zipfile

PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(PROJ, "dist", "gd-upload")
ZIP_OUT = os.path.join(OUT_DIR, "OneBayEmpty-gd-upload.zip")

EM_DASH = "\u2014"
EN_DASH = "\u2013"
# Files with a hard portal length window (200-500 chars).
RANGED = {"description.txt": (200, 500),
          "instructions.txt": (200, 500)}


def find_bundle():
    base = os.path.join(PROJ, "dist", "html5")
    candidates = [os.path.join(base, "One Bay Empty"), base]
    if os.path.isdir(base):
        for d in sorted(os.listdir(base)):
            candidates.append(os.path.join(base, d))
    for c in candidates:
        if os.path.exists(os.path.join(c, "index.html")):
            return c
    return None


def pack_zip(failures):
    bundle = find_bundle()
    if not bundle:
        failures.append("no HTML5 bundle found under dist/html5 "
                        "(build first); zip skipped")
        return
    count = 0
    with zipfile.ZipFile(ZIP_OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for root, dirs, names in os.walk(bundle):
            dirs.sort()
            for name in sorted(names):
                if name == ".gitattributes":
                    continue
                full = os.path.join(root, name)
                arc = os.path.relpath(full, bundle)
                z.write(full, arc)
                count += 1
    with zipfile.ZipFile(ZIP_OUT) as z:
        bad = z.testzip()
        names = z.namelist()
    if bad is not None:
        failures.append("testzip failed on " + str(bad))
    if "index.html" not in names:
        failures.append("index.html not at zip root")
    print("zip", ZIP_OUT, os.path.getsize(ZIP_OUT), "bytes,",
          count, "entries, testzip",
          "clean" if bad is None else "FAILED on " + str(bad) +
          ", index.html at root" if "index.html" in names
          else ", index.html MISSING at root")


def scan_copy(failures):
    txts = sorted(glob.glob(os.path.join(OUT_DIR, "*.txt")))
    seen = set()
    for path in txts:
        name = os.path.basename(path)
        seen.add(name)
        with open(path, encoding="utf-8") as f:
            text = f.read()
        # Char count excludes a single trailing newline so the
        # count matches the portal field content.
        body = text[:-1] if text.endswith("\n") else text
        print(name, len(body), "chars")
        if EM_DASH in text:
            failures.append(name + " contains an em dash")
        if EN_DASH in text:
            failures.append(name + " contains an en dash")
        if name in RANGED:
            lo, hi = RANGED[name]
            if not lo <= len(body) <= hi:
                failures.append("%s is %d chars, need %d-%d"
                                % (name, len(body), lo, hi))
    for name in sorted(RANGED):
        if name not in seen:
            failures.append(name + " missing from dist/gd-upload")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    failures = []
    pack_zip(failures)
    scan_copy(failures)
    if failures:
        for f in failures:
            print("FAIL", f)
        sys.exit(1)
    print("pack ok: zip clean, listing copy dash-free, "
          "description/instructions within 200-500 chars")


if __name__ == "__main__":
    main()
