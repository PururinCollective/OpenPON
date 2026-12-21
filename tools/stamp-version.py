#!/usr/bin/env python3
"""Stamp a release version onto the asset URLs of every page.

    python tools/stamp-version.py              # bump the version and stamp
    python tools/stamp-version.py --restamp    # re-apply the current version, no bump
    python tools/stamp-version.py --set 2026.09.06.4
    python tools/stamp-version.py --check      # report only, change nothing
    python tools/stamp-version.py --clear      # strip ?v= off css/js for local CSS work

The version is a date plus a same-day counter, e.g. 2026.09.06.2, and it lives in

    <meta name="version" content="...">

on every page. The copy in index.html is the source of truth: a bump reads it there and
writes the new value to every root *.html page. Nothing here reads git, which is the
point: a commit-hash stamp can only name the *previous* commit, so stamping and
committing took two commits to line up. A version you bump yourself is part of the same
commit as the change it describes.

Each page carries two asset URLs, the stylesheet and the script. The JSON under data/
and the world map SVG are fetched by main.js, which reads the meta tag and appends the
same ?v= to every request, so one rewrite here covers all of them.
"""

import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "index.html"

META = re.compile(r'(<meta\s+name="version"\s+content=")([^"]*)(">)')
# href/src pointing at a local .css or .js, with or without an existing stamp.
REF = re.compile(r'((?:href|src)="(?:css|js)/[^"?]+\.(?:css|js))(\?v=[^"]*)?"')


def pages():
    found = sorted(ROOT.glob("*.html"))
    if not found:
        sys.exit("no pages found in %s" % ROOT)
    return found


def read_version(html, name):
    m = META.search(html)
    if not m:
        sys.exit('no <meta name="version" content="..."> found in %s' % name)
    return m.group(2)


def next_version(current):
    """YYYY.MM.DD.N: N restarts at 1 each day, increments on same-day re-releases."""
    today = date.today().strftime("%Y.%m.%d")
    if current.startswith(today + "."):
        try:
            n = int(current.rsplit(".", 1)[1]) + 1
        except ValueError:
            n = 1
    else:
        n = 1
    return "%s.%d" % (today, n)


def main():
    args = sys.argv[1:]
    if not SOURCE.exists():
        sys.exit("not found: %s" % SOURCE)
    current = read_version(SOURCE.read_text(encoding="utf-8"), SOURCE.name)

    if "--check" in args:
        print("source version (index.html): %s" % (current or "(empty)"))
        drift = 0
        for path in pages():
            html = path.read_text(encoding="utf-8")
            version = read_version(html, path.name)
            refs = REF.findall(html)
            stamps = sorted({stamp for _, stamp in refs})
            ok = version == current and stamps == ["?v=" + current]
            drift += 0 if ok else 1
            print("  %-24s meta %-14s assets %s%s" % (
                path.name, version, ", ".join(s or "(unstamped)" for s in stamps) or "(none)",
                "" if ok else "   <- differs"))
        print("\ndata/*.json and assets/world-map.svg inherit the meta version at runtime, via main.js")
        if drift:
            sys.exit("%d page%s differ%s from index.html: run with --restamp"
                     % (drift, "" if drift == 1 else "s", "s" if drift == 1 else ""))
        return

    if "--clear" in args:
        total = 0
        for path in pages():
            out, count = REF.subn(r'\1"', path.read_text(encoding="utf-8"))
            path.write_text(out, encoding="utf-8", newline="")
            total += count
        # The meta tags stay put, so --restamp can put the stamps back without a bump.
        print("cleared %d asset stamp%s across %d pages; meta version %s left in place"
              % (total, "" if total == 1 else "s", len(pages()), current))
        return

    if "--set" in args:
        try:
            version = args[args.index("--set") + 1]
        except IndexError:
            sys.exit("--set needs a version, e.g. --set 2026.09.06.4")
    elif "--restamp" in args:
        version = current
        if not version:
            sys.exit("meta version is empty: use --set or bump instead")
    else:
        version = next_version(current)

    total = 0
    for path in pages():
        html = path.read_text(encoding="utf-8")
        read_version(html, path.name)
        out = META.sub(lambda m: m.group(1) + version + m.group(3), html, count=1)
        out, count = REF.subn(r'\1?v=%s"' % version, out)
        if not count:
            sys.exit("no css/js references found in %s" % path.name)
        path.write_text(out, encoding="utf-8", newline="")
        total += count

    moved = version != current
    print("version %s%s" % (version, "  (was %s)" % current if moved and current else ""))
    print("stamped %d asset reference%s across %d pages; data and map requests inherit it at runtime"
          % (total, "" if total == 1 else "s", len(pages())))


if __name__ == "__main__":
    main()
