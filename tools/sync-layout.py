#!/usr/bin/env python3
"""Copy the shared layout into every page.

    python tools/sync-layout.py            # rewrite pages whose layout is out of date
    python tools/sync-layout.py --check    # report only, exit 1 if any page differs

The site has no build step: every page is a complete HTML file that a web server can
serve as it is. The parts every page shares live once, in tools/layout/:

    header.html      skip link, brand and main navigation
    prefooter.html   the Responsible Use band above the footer
    footer.html      footer navigation, sponsor and copyright line

Each page marks where a part goes:

    <!-- layout:header -->
    ...replaced on every run...
    <!-- /layout:header -->

A page leaves a part out by leaving out its markers. responsible-use.html has no
prefooter, since the band would only point back at the page itself.

In the header, the navigation link to the current page gets aria-current="page", which
is what the stylesheet uses to mark it as active.
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LAYOUT = ROOT / "tools" / "layout"
PARTS = ("header", "prefooter", "footer")


def block(name):
    return re.compile(r"(<!-- layout:%s -->\n)(.*?)(<!-- /layout:%s -->)" % (name, name), re.S)


def render(name, page):
    text = (LAYOUT / (name + ".html")).read_text(encoding="utf-8")
    if not text.endswith("\n"):
        text += "\n"
    if name == "header" and page != "index.html":
        link = '<a href="%s">' % page
        if link in text:
            text = text.replace(link, '<a href="%s" aria-current="page">' % page, 1)
    return text


def main():
    check = "--check" in sys.argv[1:]
    pages = sorted(ROOT.glob("*.html"))
    if not pages:
        sys.exit("no pages found in %s" % ROOT)

    stale = []
    for path in pages:
        html = path.read_text(encoding="utf-8")
        out = html
        found = []
        for name in PARTS:
            pattern = block(name)
            if pattern.search(out):
                found.append(name)
                content = render(name, path.name)
                out = pattern.sub(lambda m: m.group(1) + content + m.group(3), out, count=1)
        if out != html:
            stale.append(path.name)
            if not check:
                path.write_text(out, encoding="utf-8", newline="")
        print("%-24s %s%s" % (path.name, ", ".join(found) or "(no layout markers)",
                              "  <- updated" if out != html and not check else
                              "  <- out of date" if out != html else ""))

    if check and stale:
        sys.exit("%d page%s out of date: run python tools/sync-layout.py"
                 % (len(stale), "" if len(stale) == 1 else "s"))


if __name__ == "__main__":
    main()
