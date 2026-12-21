# OpenPON

The website of the **Open PON Foundation**: [openpon.org](https://openpon.org/)

A vendor-neutral, volunteer effort for open, interoperable and privacy-respecting passive
optical networking. Static HTML, CSS and JavaScript. No framework, no dependencies and no
build step to deploy: upload the folder and it runs.

---

## Structure

```
index.html               Home
about.html               Mission, scope, principles, aligned organisations
programmes.html          NIJIKA, Peter-PON, RemixWrt IIDX, other development,
                         silicon platforms, firmware catalogue
pppoe-half-bridge.html   PPPoE Half-Bridge: how it works, availability, measurements
deployments.html         World map, countries, field results, host hardware, suppliers
community.html           Contributors, supporting organisations, sponsors
news.html                Development updates
responsible-use.html     Safety notice for custom PON equipment

css/style.css            every style: design tokens, components, responsive, print
js/main.js               fetches data/ and renders every data-driven block
data/*.json              site content
assets/                  logo, share image, sponsor logo, figures, world map
tools/                   release and maintenance scripts (not part of the site)
  layout/                header, footer and Responsible Use band shared by every page
robots.txt               crawler rules and sitemap pointer
sitemap.xml              every page
```

## Design

Light theme only. The design tokens sit at the top of `css/style.css` (`--c-*` colours,
`--fs-*` type sizes, `--s-*` spacing) and every component uses them, so a colour or spacing
change is made in one place.

* **Colour.** White and off-white grounds, near-black and grey text, one corporate blue
  accent (`--c-accent`). Red is reserved for the Responsible Use notice. Text colours meet
  WCAG AA contrast on both grounds.
* **Type.** System fonts only, so nothing is downloaded: a serif for page and section
  headings, a sans-serif for text and interface, a monospace for codes and versions.
* **Motion.** Hover colour changes and the map labels only. Everything respects
  `prefers-reduced-motion`.
* **Copy.** Formal, third person, British spelling, no em dashes.

## Editing content

Every data-driven block on a page carries `data-render="name"`. `main.js` maps each name
to the data files it needs, so a page only fetches what it shows.

| File                | Shown on                                   |
| ------------------- | ------------------------------------------ |
| `news.json`         | News; latest two items on Home             |
| `programmes.json`   | Programmes (trees); programme cards on Home |
| `platforms.json`    | Programmes, silicon platforms              |
| `firmware.json`     | Programmes, firmware catalogue and other development; Home counter |
| `halfbridge.json`   | PPPoE Half-Bridge availability; summary on Home |
| `countries.json`    | Deployments map and country list; map on Home; counters |
| `achievements.json` | Deployments, field results                 |
| `devices.json`      | Deployments, host hardware; Home counter   |
| `suppliers.json`    | Deployments, regional suppliers            |
| `people.json`       | Community, contributors; Home counter      |
| `companies.json`    | Community, supporting organisations        |

Notes:

* **Status chips.** `news.json`, `platforms.json`, the `variants` in `firmware.json` and the
  tree nodes in `programmes.json` take a `status` (the label shown) and a `level` (the
  colour): `stable`, `beta`, `dev`, `experimental` or `planned`. Omit `status` for no chip.
* **`news.json`**: newest first. `id` sets the anchor (`news.html#id`) and should not change
  once published; without it the anchor is made from the title. `body` is an array of
  paragraphs. `figure` is optional: `{ "src", "width", "height", "alt", "caption" }`.
  `links` is optional: `[{ "label", "url" }]`.
* **`programmes.json`**: one entry per programme, rendered with its development tree.
  `id` is the anchor (`programmes.html#nijika`). `tree` is a list of rows from top to
  bottom; each row has `nodes`, and each node takes `name`, optional `note`, `status` and
  `level`. Lines are drawn between consecutive rows: equal counts run straight down,
  otherwise the rows join through a shared bar, which covers forks and merges. `via` on a
  row labels the lines into it. A node with level `dev` or `planned` gets a dashed border.
  `others` lists names from `firmware.json` for the Other development list.
* **`firmware.json`**: one entry should carry `"featured": true`; it sorts first. `variants`
  render as a table of builds, each with `name`, `status`, `level`, `target` and `base`.
  The catalogue anchor is `#fw-` plus the name in lower case with hyphens.
* **`halfbridge.json`**: `available` is `true` or `false`. `firmware` may be `null` for a
  platform family that has no assigned firmware yet. `updated` is printed under the table.
* **`countries.json`**: `region` groups the list. `lat` and `lon` place the marker; they
  mark the country, so a point inside a small country can be used where two capitals would
  overlap (Lebanon and Jordan do this). Without them the marker goes to a point inside the
  country's largest polygon. `code` is ISO 3166-1 alpha-2 and must match the map.
* **`devices.json`**: `level` is `full`, `good` or `open`. A `featured` entry renders as
  the wide lead card with `summary`, `recommended` and `features`.
* **`people.json`**: `github`, `community` and `formerly` are optional. Anyone whose
  `roles` include "Lead" is listed under Programme leads.
* **`companies.json`**: `asn` and `website` are optional.
* **`suppliers.json`**: `contact` is optional: `{ "type", "value", "url" }`. `tier` sets
  the badge and the order within a country:

  | `tier`        | Badge                | Means                                                  |
  | ------------- | -------------------- | ------------------------------------------------------ |
  | `"msp"`       | Managed IT · MSP     | Takes the deployment end to end, procurement in the customer's name |
  | `"trade"`     | Trade supply         | A business selling hardware, deployment left to the buyer |
  | `"community"` | Community supply     | An individual supplying sticks and firmware help, voluntarily |

  Vendors sort `msp`, then `trade`, then `community`, then untiered. The sort happens in
  `main.js`, so `suppliers.json` can stay in whatever order reads best; within a tier the
  authored order is kept. An unknown tier logs a `console.warn` naming the vendor. The tier
  legend is written in `deployments.html`; a new tier needs a legend row there too.

The pages read these over `fetch`, so the site **must be served over HTTP**. Opening a page
straight off the disk shows a load error in every data block.

## Shared layout

Every page is a complete HTML file. The header, the footer and the Responsible Use band
above the footer are kept once, in `tools/layout/`, and copied into each page between
markers:

```html
<!-- layout:header -->
...replaced by the tool...
<!-- /layout:header -->
```

After editing anything in `tools/layout/`, run:

```bash
python tools/sync-layout.py            # rewrite pages whose layout is out of date
python tools/sync-layout.py --check    # report only, exit 1 if any page differs
```

The tool also marks the current page in the navigation with `aria-current="page"`. A page
leaves a part out by leaving out its markers: `index.html` and `responsible-use.html` have
no Responsible Use band, since both carry the notice in their own content.

To add a page, copy an existing one, change its `<title>`, description, canonical URL,
Open Graph tags and JSON-LD, link it from `tools/layout/header.html` or `footer.html`, run
`sync-layout.py`, add it to `sitemap.xml`, and stamp the version.

## World map

`assets/world-map.svg` is generated from the Natural Earth 1:110m country outlines (public
domain), as packaged by world-atlas. The source file is only needed to rebuild the map:

```bash
curl -fsSL -o countries-110m.json https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json
python -I tools/build-world-map.py countries-110m.json
```

The script projects the outlines with Natural Earth 1, simplifies each shared border once
so neighbours stay aligned, cuts the rings that cross the 180th meridian, leaves out
Antarctica, and keys every country by its ISO alpha-2 code. `main.js` loads the SVG, shades
the countries in `countries.json` and places a marker on each. Hovering a marker, a shaded
country or a list entry highlights all three.

## Local preview

```bash
python -m http.server 8000 --bind 0.0.0.0
```

Then <http://localhost:8000/>, or `http://<your-lan-ip>:8000/` from another device on the
network. Browsers cache `style.css` hard: use **Ctrl+F5** after editing CSS. JSON edits need
no such thing on localhost; see [Cache busting](#cache-busting).

## Cache busting

Every CSS, JS, JSON and map request carries a release version:

```
css/style.css?v=2026.12.21.1
js/main.js?v=2026.12.21.1
data/companies.json?v=2026.12.21.1
assets/world-map.svg?v=2026.12.21.1
```

The version lives in `<meta name="version">` on every page, with `index.html` as the source
of truth. `main.js` reads it and appends the same `?v=` to every `data/` and map request,
so those files are covered without being listed anywhere. Format is `YYYY.MM.DD.N`, where
`N` restarts at 1 each day and increments on same-day re-releases.

Bump and stamp every page in one step, then commit:

```bash
python tools/stamp-version.py
```

| Command                                    | Effect                                        |
| ------------------------------------------ | --------------------------------------------- |
| `python tools/stamp-version.py`            | bump the version and stamp every page         |
| `python tools/stamp-version.py --restamp`  | re-apply the current version, no bump         |
| `python tools/stamp-version.py --set X`    | set an explicit version                       |
| `python tools/stamp-version.py --check`    | report what is stamped, exit 1 on a mismatch  |
| `python tools/stamp-version.py --clear`    | strip `?v=` off css/js for local CSS work     |

**Why not the git commit hash.** A commit-hash stamp can only name the commit *before* the
one being made, so stamping and committing took two commits to line up, and the stamp
drifted whenever the second step was skipped. A version bumped by hand is part of the same
commit as the change it describes.

`--clear` leaves the meta tags alone, so `--restamp` puts the stamps back without a bump.

### Local development

`main.js` skips the version on `localhost`, `127.0.0.1` and `file:`, and requests the JSON
with `cache: no-cache` instead. Editing `data/*.json` locally works without a bump.

* **CSS and JS are still stamped locally**, because those URLs are written into the HTML.
  After a stylesheet edit, use **Ctrl+F5**, or run `--clear` while working and `--restamp`
  when done.
* **LAN preview behaves like production.** Reaching the server on `192.168.x.x` from a phone
  takes the stamped path, so bump or `--clear` before testing data changes that way.

## Cloudflare

A version in the URL only helps if the cache key includes it, and if the HTML naming that
version is not itself stale. Both are Cloudflare settings.

**1. Do not cache the HTML pages.** If a page is held at the edge, visitors keep getting the
old `<meta name="version">` and the old `?v=`, and so the old CSS, JS and JSON, however many
times the version is bumped. Serve `*.html` with `Cache-Control: no-cache` so it revalidates
on every request.

**2. Check that the cache level is Standard.** Standard makes the query string part of the
cache key, which is what makes `?v=` work. A Page Rule or Cache Rule set to *Ignore Query
String* strips it, and every version collapses onto the same cached object.

**3. `.json` is not cached by Cloudflare by default.** It is not in the default static
extension list, so JSON is cached only if a *Cache Everything* rule puts it there. That is
fine with versioned URLs, provided rule 1 keeps the HTML out of it.

Suggested origin headers:

| Path                              | `Cache-Control`                          |
| --------------------------------- | ---------------------------------------- |
| `/`, `/*.html`                    | `no-cache`                               |
| `/css/`, `/js/`, `/data/`         | `public, max-age=31536000, immutable`    |
| `/assets/world-map.svg`           | `public, max-age=31536000, immutable`    |
| `/robots.txt`, `/sitemap.xml`     | `public, max-age=3600`                   |

Those are safe because the URLs are versioned: a bump produces a new URL, so nothing has to
expire. Also check **Browser Cache TTL** in the Cloudflare dashboard; a fixed value there
overrides the origin header on its way to the browser.

## SEO

**In every page:** its own title and meta description, `rel="canonical"`, a `robots` meta
with `max-image-preview:large`, Open Graph and X/Twitter tags, and JSON-LD: `Organization`
and `WebSite` on the home page; a page type and `BreadcrumbList` on the others
(`TechArticle` for PPPoE Half-Bridge).

**In the repo root:** `robots.txt` and `sitemap.xml`, which lists every page.

Google and Bing are the only two consoles that need a submission. Yahoo Search is served by
Bing, and DuckDuckGo builds its index from its own crawler plus Bing.

### After the domain goes live

1. **Google**: add the property in [Search Console](https://search.google.com/search-console),
   paste the verification token into the commented `google-site-verification` meta in
   `index.html` and uncomment it. Then submit `https://openpon.org/sitemap.xml`.
2. **Bing**: the same in [Bing Webmaster Tools](https://www.bing.com/webmasters), using the
   commented `msvalidate.01` meta. Bing can also import the property from Search Console.
3. Confirm that `https://openpon.org/robots.txt` and `/sitemap.xml` both return 200.
4. Serve the site over HTTPS on one hostname, with or without `www`, and redirect the
   other to it. Two reachable hostnames split ranking signals.

When a page changes substantially, update its `<lastmod>` in `sitemap.xml`.

## Link previews

Every page carries Open Graph and X/Twitter Card tags. Open Graph is read by Facebook,
LinkedIn, Discord, Telegram, WhatsApp, Slack and Mastodon; X reads the `twitter:` tags and
falls back to Open Graph.

The share image is `assets/og-cover.png` (1024x512, 2:1), referenced by **absolute URL**,
since scrapers do not resolve relative paths. `og:image:width` and `og:image:height` are
declared so the card lays out before the image loads. Facebook and LinkedIn recommend at
least 1200x630; a 1200x630 export would render sharper there. Replace the file and update the
two size tags on every page.

Test a preview before announcing anywhere. Each platform caches aggressively, and these
tools also force a re-scrape:

* [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/)
* [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/)
* [Google Rich Results Test](https://search.google.com/test/rich-results), for the JSON-LD

## Deploying

Run `python tools/sync-layout.py --check` and `python tools/stamp-version.py`, then upload
the eight `*.html` pages, `robots.txt`, `sitemap.xml`, `css/`, `js/`, `data/` and `assets/`
to the web root. Any static host will do. `data/` must sit alongside the pages and stay
publicly readable, or the pages render empty.

Not part of the site and not needed on the server: `tools/`, `ONF_TMP.png` and `perfect.png`
at the root, `assets/openpon-banner.png` (no longer used by any page), and the `*.md` briefs
and `logo-mark.svg.old` inside `assets/`. Anything under `assets/` is served, so those briefs
would be publicly reachable; `robots.txt` asks crawlers to skip them, which stops indexing
but not access. Move them out of `assets/` before deploying if they should not be public.

## Licence

GPL-2.0, see [LICENSE](LICENSE).
