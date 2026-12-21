#!/usr/bin/env python3
"""Build assets/world-map.svg from Natural Earth country outlines.

    python -I tools/build-world-map.py path/to/countries-110m.json
    python -I tools/build-world-map.py path/to/countries-110m.json --out assets/world-map.svg

The input is the TopoJSON file from the world-atlas package, which carries the Natural
Earth 1:110m admin 0 countries (public domain):

    https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json

The input is read once, at build time. Only the SVG this script writes is served.

What the SVG holds:

* One <path> per country, keyed by ISO 3166-1 alpha-2 in data-cc. main.js shades the
  countries listed in data/countries.json and places a marker on each.
* data-lx / data-ly on each path: a label point inside the country's largest polygon,
  used for the marker when a country in countries.json has no lat/lon of its own.
* One border mesh: only the arcs shared by two different countries, so borders are
  drawn once and coastlines are not outlined.
* The projection (Natural Earth 1) and its fit, as data-k, data-tx, data-ty on the root,
  so main.js can project a lat/lon onto the same coordinates.

Antarctica is left out. Arcs are simplified once each, in longitude and latitude, so two
neighbours always share the same simplified border. Rings that cross the 180th meridian
(the Russian mainland at Chukotka, Wrangel Island, part of Fiji) are cut there, and the
part beyond it is drawn at the other edge of the map.
"""

import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "assets" / "world-map.svg"

WIDTH = 1000.0       # viewBox width
PAD = 6.0            # viewBox padding
TOLERANCE = 0.45     # simplification tolerance, in viewBox units
SCALE = 10           # coordinates are written with one decimal

SKIP = {"010"}       # Antarctica

# ISO 3166-1 numeric to alpha-2.
ISO = {
    "004": "AF", "008": "AL", "012": "DZ", "016": "AS", "020": "AD", "024": "AO",
    "028": "AG", "031": "AZ", "032": "AR", "036": "AU", "040": "AT", "044": "BS",
    "048": "BH", "050": "BD", "051": "AM", "052": "BB", "056": "BE", "060": "BM",
    "064": "BT", "068": "BO", "070": "BA", "072": "BW", "076": "BR", "084": "BZ",
    "090": "SB", "096": "BN", "100": "BG", "104": "MM", "108": "BI", "112": "BY",
    "116": "KH", "120": "CM", "124": "CA", "132": "CV", "140": "CF", "144": "LK",
    "148": "TD", "152": "CL", "156": "CN", "158": "TW", "170": "CO", "174": "KM",
    "178": "CG", "180": "CD", "188": "CR", "191": "HR", "192": "CU", "196": "CY",
    "203": "CZ", "204": "BJ", "208": "DK", "214": "DO", "218": "EC", "222": "SV",
    "226": "GQ", "231": "ET", "232": "ER", "233": "EE", "238": "FK", "242": "FJ",
    "246": "FI", "250": "FR", "260": "TF", "262": "DJ", "266": "GA", "268": "GE",
    "270": "GM", "275": "PS", "276": "DE", "288": "GH", "300": "GR", "304": "GL",
    "320": "GT", "324": "GN", "328": "GY", "332": "HT", "340": "HN", "348": "HU",
    "352": "IS", "356": "IN", "360": "ID", "364": "IR", "368": "IQ", "372": "IE",
    "376": "IL", "380": "IT", "384": "CI", "388": "JM", "392": "JP", "398": "KZ",
    "400": "JO", "404": "KE", "408": "KP", "410": "KR", "414": "KW", "417": "KG",
    "418": "LA", "422": "LB", "426": "LS", "428": "LV", "430": "LR", "434": "LY",
    "440": "LT", "442": "LU", "450": "MG", "454": "MW", "458": "MY", "466": "ML",
    "478": "MR", "484": "MX", "496": "MN", "498": "MD", "499": "ME", "504": "MA",
    "508": "MZ", "512": "OM", "516": "NA", "524": "NP", "528": "NL", "540": "NC",
    "548": "VU", "554": "NZ", "558": "NI", "562": "NE", "566": "NG", "578": "NO",
    "586": "PK", "591": "PA", "598": "PG", "600": "PY", "604": "PE", "608": "PH",
    "616": "PL", "620": "PT", "624": "GW", "626": "TL", "630": "PR", "634": "QA",
    "642": "RO", "643": "RU", "646": "RW", "682": "SA", "686": "SN", "688": "RS",
    "694": "SL", "703": "SK", "704": "VN", "705": "SI", "706": "SO", "710": "ZA",
    "716": "ZW", "724": "ES", "728": "SS", "729": "SD", "732": "EH", "740": "SR",
    "748": "SZ", "752": "SE", "756": "CH", "760": "SY", "762": "TJ", "764": "TH",
    "768": "TG", "780": "TT", "784": "AE", "788": "TN", "792": "TR", "795": "TM",
    "800": "UG", "804": "UA", "807": "MK", "818": "EG", "826": "GB", "834": "TZ",
    "840": "US", "854": "BF", "858": "UY", "860": "UZ", "862": "VE", "887": "YE",
    "894": "ZM",
}

# Features that carry no ISO numeric id in the source. N. Cyprus and Somaliland are
# drawn as part of the UN member state, so no border is drawn through either.
BY_NAME = {"Kosovo": "XK", "N. Cyprus": "CY", "Somaliland": "SO"}


# --------------------------------------------------------------------- projection

def natural_earth1(lon, lat):
    """Natural Earth 1 (Savric, Jenny, Patterson, Hurni), raw, degrees in."""
    lam, phi = math.radians(lon), math.radians(lat)
    phi2 = phi * phi
    phi4 = phi2 * phi2
    x = lam * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4)))
    y = phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)))
    return x, y


# ----------------------------------------------------------------------- geometry

def decode_arcs(topo):
    """Arcs as lists of (lon, lat)."""
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:
        x = y = 0
        points = []
        for dx, dy in arc:
            x += dx
            y += dy
            points.append((x * sx + tx, y * sy + ty))
        arcs.append(points)
    return arcs


def unwrap(points):
    """Make longitude continuous: a step of more than 180 degrees is a crossing of the
    180th meridian, so shift everything after it by a full turn."""
    if not points:
        return []
    out = [points[0]]
    offset = 0.0
    for (x0, _), (x1, y1) in zip(points, points[1:]):
        step = x1 - x0
        if step > 180:
            offset -= 360
        elif step < -180:
            offset += 360
        out.append((x1 + offset, y1))
    return out


def perp_dist(p, a, b):
    (px, py), (ax, ay), (bx, by) = p, a, b
    dx, dy = bx - ax, by - ay
    if dx == 0 and dy == 0:
        return math.hypot(px - ax, py - ay)
    t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
    t = max(0.0, min(1.0, t))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def douglas_peucker(points, tol):
    if len(points) < 3:
        return points[:]
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        i, j = stack.pop()
        best, index = -1.0, -1
        for k in range(i + 1, j):
            d = perp_dist(points[k], points[i], points[j])
            if d > best:
                best, index = d, k
        if best > tol:
            keep[index] = True
            stack.append((i, index))
            stack.append((index, j))
    return [p for p, k in zip(points, keep) if k]


def simplify_arc(points, tol):
    """A closed arc (an island drawn as one loop) would collapse to its two identical
    endpoints, so split it at the point farthest from the start first."""
    if len(points) > 3 and points[0] == points[-1]:
        start = points[0]
        far = max(range(len(points)), key=lambda k: math.hypot(points[k][0] - start[0],
                                                               points[k][1] - start[1]))
        out = douglas_peucker(points[:far + 1], tol)[:-1] + douglas_peucker(points[far:], tol)
        return out if len(out) >= 4 else points[:]
    return douglas_peucker(points, tol)


def clip_half(points, x, keep_below):
    """Sutherland-Hodgman against the vertical line lon = x. Open ring in, open ring out."""
    out = []
    n = len(points)
    for i in range(n):
        cur, prev = points[i], points[i - 1]
        cur_in = cur[0] <= x if keep_below else cur[0] >= x
        prev_in = prev[0] <= x if keep_below else prev[0] >= x
        if cur_in != prev_in:
            t = (x - prev[0]) / (cur[0] - prev[0])
            out.append((x, prev[1] + t * (cur[1] - prev[1])))
        if cur_in:
            out.append(cur)
    return out


def split_at_antimeridian(ring):
    """Return the ring as one or more pieces, each within -180..180."""
    pts = unwrap(ring)
    if pts and pts[0] == pts[-1]:
        pts = pts[:-1]
    lo, hi = min(p[0] for p in pts), max(p[0] for p in pts)
    if lo >= -180 and hi <= 180:
        return [pts]
    pieces = [clip_half(clip_half(pts, 180, True), -180, False)]
    if hi > 180:
        pieces.append([(lon - 360, lat) for lon, lat in clip_half(pts, 180, False)])
    if lo < -180:
        pieces.append([(lon + 360, lat) for lon, lat in clip_half(pts, -180, True)])
    return [p for p in pieces if len(p) >= 3]


def polygon_rings(geom):
    if geom["type"] == "Polygon":
        return [geom["arcs"]]
    if geom["type"] == "MultiPolygon":
        return geom["arcs"]
    return []


def ring_from_arcs(ring, arcs):
    out = []
    for index in ring:
        arc = arcs[index] if index >= 0 else arcs[~index][::-1]
        out.extend(arc if not out else arc[1:])
    return out


def signed_area(pts):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        a += x1 * y2 - x2 * y1
    return a / 2.0


def centroid(pts):
    a = signed_area(pts)
    if abs(a) < 1e-12:
        xs, ys = zip(*pts)
        return sum(xs) / len(xs), sum(ys) / len(ys)
    cx = cy = 0.0
    for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]):
        f = x1 * y2 - x2 * y1
        cx += (x1 + x2) * f
        cy += (y1 + y2) * f
    return cx / (6.0 * a), cy / (6.0 * a)


# ------------------------------------------------------------------------- output

def fmt(n):
    """Integer tenths to the shortest decimal string: 125 -> 12.5, 120 -> 12, -5 -> -.5"""
    s = ("%d" % (n // SCALE)) if n % SCALE == 0 else ("%.1f" % (n / SCALE))
    if s.startswith("0."):
        s = s[1:]
    elif s.startswith("-0."):
        s = "-" + s[2:]
    return s


def pair(dx, dy):
    a, b = fmt(dx), fmt(dy)
    return a + ("" if b.startswith("-") else " ") + b


def path_data(lines, closed):
    """Relative path commands from integer-tenth coordinates. Deltas are taken between
    rounded points, so rounding never accumulates along a long coastline."""
    out = []
    for pts in lines:
        clean = []
        for p in pts:
            if not clean or p != clean[-1]:
                clean.append(p)
        if closed and len(clean) > 1 and clean[0] == clean[-1]:
            clean.pop()
        if len(clean) < (3 if closed else 2):
            continue
        x0, y0 = clean[0]
        steps = []
        px, py = x0, y0
        for x, y in clean[1:]:
            steps.append(pair(x - px, y - py))
            px, py = x, y
        out.append("M" + pair(x0, y0) + "l" + " ".join(steps).replace(" -", "-") + ("z" if closed else ""))
    return "".join(out)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("source", help="countries-110m.json (world-atlas TopoJSON)")
    ap.add_argument("--out", default=str(DEFAULT_OUT), help="output SVG path")
    args = ap.parse_args()

    topo = json.loads(Path(args.source).read_text(encoding="utf-8"))
    if topo.get("type") != "Topology" or "countries" not in topo.get("objects", {}):
        sys.exit("not a world-atlas countries topology: %s" % args.source)

    arcs = decode_arcs(topo)
    geoms = [g for g in topo["objects"]["countries"]["geometries"] if g.get("id") not in SKIP]

    # Country code per geometry, and which codes use each arc.
    codes, unknown, arc_codes = [], [], {}
    for g in geoms:
        name = (g.get("properties") or {}).get("name", "?")
        cc = ISO.get(g.get("id")) or BY_NAME.get(name)
        if not cc:
            unknown.append("%s (%s)" % (name, g.get("id")))
            cc = "_" + str(len(codes))
        codes.append(cc)
        for polygon in polygon_rings(g):
            for ring in polygon:
                for index in ring:
                    arc_codes.setdefault(index if index >= 0 else ~index, set()).add(cc)
    if unknown:
        print("no ISO code for: " + ", ".join(unknown), file=sys.stderr)
    used = sorted(arc_codes)

    # Fit the projection to the land, Antarctica excluded.
    raw = [natural_earth1(lon, lat) for i in used for lon, lat in arcs[i]]
    min_x = min(p[0] for p in raw)
    max_x = max(p[0] for p in raw)
    min_y = min(p[1] for p in raw)
    max_y = max(p[1] for p in raw)
    k = (WIDTH - 2 * PAD) / (max_x - min_x)
    tx = PAD - min_x * k
    ty = PAD + max_y * k                          # SVG y runs down
    height = (max_y - min_y) * k + 2 * PAD

    def to_view(lon, lat):
        x, y = natural_earth1(lon, lat)
        return (int(round((x * k + tx) * SCALE)), int(round((-y * k + ty) * SCALE)))

    # Simplify each arc once, in degrees. One viewBox unit is at least 1/k radians of
    # latitude or longitude anywhere on the map, so this never exceeds TOLERANCE units.
    tol_deg = math.degrees(TOLERANCE / k)
    simplified = {i: simplify_arc(unwrap(arcs[i]), tol_deg) for i in used}

    # Rings per country, cut at the 180th meridian where they cross it.
    by_code, order = {}, []
    for g, cc in zip(geoms, codes):
        entry = by_code.setdefault(cc, {"rings": [], "exteriors": []})
        if cc not in order:
            order.append(cc)
        for polygon in polygon_rings(g):
            for n, ring in enumerate(polygon):
                for piece in split_at_antimeridian(ring_from_arcs(ring, simplified)):
                    view = [to_view(lon, lat) for lon, lat in piece]
                    entry["rings"].append(view)
                    if n == 0:
                        entry["exteriors"].append(view)

    body = []
    for cc in sorted(order):
        entry = by_code[cc]
        d = path_data(entry["rings"], closed=True)
        if not d:
            continue
        largest = max(entry["exteriors"], key=lambda pts: abs(signed_area(pts)))
        lx, ly = centroid(largest)
        attrs = ' data-lx="%s" data-ly="%s"' % (fmt(int(round(lx))), fmt(int(round(ly))))
        if cc.startswith("_"):
            body.append('<path%s d="%s"/>' % (attrs, d))
        else:
            body.append('<path data-cc="%s"%s d="%s"/>' % (cc, attrs, d))

    # Borders: arcs shared by two different countries, drawn once. None of them crosses
    # the 180th meridian, so they need no cutting.
    border_lines = [[to_view(lon, lat) for lon, lat in simplified[i]]
                    for i in used if len(arc_codes[i]) > 1]
    borders = path_data(border_lines, closed=False)

    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" '
        'data-projection="naturalEarth1" data-k="%.6f" data-tx="%.4f" data-ty="%.4f">\n'
        '<!-- Generated by tools/build-world-map.py from Natural Earth 1:110m admin 0 '
        'countries (public domain, via world-atlas). Do not edit by hand. -->\n'
        '<g class="map-land">\n%s\n</g>\n'
        '<path class="map-borders" d="%s"/>\n'
        '</svg>\n'
    ) % (fmt(int(round(WIDTH * SCALE))), fmt(int(round(height * SCALE))), k, tx, ty,
         "\n".join(body), borders)

    out = Path(args.out)
    out.write_text(svg, encoding="utf-8", newline="\n")
    print("wrote %s: %d countries, %d border arcs, %.1f KB, viewBox 0 0 %d %.1f"
          % (out, len(body), len(border_lines), len(svg.encode("utf-8")) / 1024.0,
             WIDTH, height))


if __name__ == "__main__":
    main()
