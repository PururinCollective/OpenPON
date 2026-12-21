/* ==========================================================================
   Open PON Foundation: openpon.org
   Renders page content from the JSON files in /data.

   Every page marks its data-driven blocks with data-render="name". Each name below maps
   to the data files it needs and a renderer, so a page only fetches what it shows. A
   file needed by two blocks on one page is fetched once.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- utils */

  var esc = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  var $  = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  };

  function slug(text) {
    var s = String(text).toLowerCase();
    if (s.normalize) s = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  /* Release version, stamped into every page by tools/stamp-version.py. Read from the
     meta tag so data and map requests carry it too: those URLs are built here, not
     written in the HTML, and a CDN will hold on to them. */
  var VERSION = (function () {
    var meta = document.querySelector('meta[name="version"]');
    return meta && meta.content ? meta.content : '';
  })();

  /* Served off a dev machine: never stamp, always revalidate, so a JSON edit shows up
     without a version bump. LAN addresses are left out on purpose: a LAN preview behaves
     like production. */
  var IS_DEV = location.protocol === 'file:' ||
               /^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(location.hostname);

  var requests = {};

  function fetchOnce(url, type) {
    if (!requests[url]) {
      var stamped = (!IS_DEV && VERSION) ? url + '?v=' + encodeURIComponent(VERSION) : url;
      var opts = (!IS_DEV && VERSION) ? undefined : { cache: 'no-cache' };
      requests[url] = fetch(stamped, opts).then(function (res) {
        if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
        return type === 'text' ? res.text() : res.json();
      });
    }
    return requests[url];
  }

  function loadData(file) { return fetchOnce('data/' + file, 'json'); }

  /* ---------------------------------------------------------- fragments */

  var LEVELS = ['stable', 'beta', 'dev', 'experimental', 'planned', 'available', 'pending'];

  function statusChip(label, level) {
    if (!label) return '';
    var cls = LEVELS.indexOf(level) >= 0 ? ' status--' + level : '';
    return '<span class="status' + cls + '">' + esc(label) + '</span>';
  }

  function paragraphs(body, cls) {
    var list = Array.isArray(body) ? body : (body ? [body] : []);
    return list.map(function (p) {
      return '<p' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(p) + '</p>';
    }).join('');
  }

  function extLink(url, text, cls) {
    return '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="' + esc(url) +
           '" rel="external">' + esc(text) + '</a>';
  }

  function linkList(links) {
    if (!links || !links.length) return '';
    return '<ul class="link-list">' + links.map(function (l) {
      return '<li>' + extLink(l.url, l.label, 'is-external') + '</li>';
    }).join('') + '</ul>';
  }

  function facts(rows, cls) {
    if (!rows || !rows.length) return '';
    return '<dl class="facts' + (cls ? ' ' + cls : '') + '">' + rows.map(function (r) {
      return '<dt>' + esc(r.label) + '</dt><dd>' + esc(r.value) + '</dd>';
    }).join('') + '</dl>';
  }

  function figure(f) {
    var size = f.width ? ' width="' + esc(f.width) + '" height="' + esc(f.height) + '"' : '';
    return '<figure class="figure">' +
             '<a href="' + esc(f.src) + '">' +
               '<img src="' + esc(f.src) + '" alt="' + esc(f.alt) + '"' + size +
               ' loading="lazy" decoding="async">' +
             '</a>' +
             (f.caption ? '<figcaption>' + esc(f.caption) + '</figcaption>' : '') +
           '</figure>';
  }

  var GITHUB_ICON =
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 ' +
    '0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 ' +
    '1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 ' +
    '0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 ' +
    '0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>';

  /* ------------------------------------------------------------- news */

  function newsId(n) { return n.id || slug(n.title); }

  function renderNews(el, list) {
    el.innerHTML = '<ol class="news-list">' + list.map(function (n) {
      return '<li class="news-item" id="' + esc(newsId(n)) + '">' +
               '<div class="news-item__meta">' +
                 '<span class="news-item__date">' + esc(n.date) + '</span>' +
                 (n.platform ? '<span class="label">' + esc(n.platform) + '</span>' : '') +
                 statusChip(n.status, n.level) +
               '</div>' +
               '<article class="news-item__body" aria-labelledby="' + esc(newsId(n)) + '-title">' +
                 '<h2 id="' + esc(newsId(n)) + '-title">' + esc(n.title) + '</h2>' +
                 paragraphs(n.body) +
                 (n.authors ? '<p class="news-item__by">Credit: <b>' + esc(n.authors) + '</b></p>' : '') +
                 linkList(n.links) +
                 (n.figure ? figure(n.figure) : '') +
               '</article>' +
             '</li>';
    }).join('') + '</ol>';
  }

  function renderNewsLatest(el, list) {
    var limit = parseInt(el.getAttribute('data-limit'), 10) || 3;
    el.innerHTML = '<ol class="news-brief">' + list.slice(0, limit).map(function (n) {
      var first = Array.isArray(n.body) ? n.body[0] : n.body;
      return '<li>' +
               '<div class="news-brief__meta">' +
                 '<span class="news-item__date">' + esc(n.date) + '</span>' +
                 (n.platform ? '<span class="label">' + esc(n.platform) + '</span>' : '') +
                 statusChip(n.status, n.level) +
               '</div>' +
               '<h3><a href="news.html#' + esc(newsId(n)) + '">' + esc(n.title) + '</a></h3>' +
               (first ? '<p>' + esc(first) + '</p>' : '') +
             '</li>';
    }).join('') + '</ol>';
  }

  /* -------------------------------------------------------- programmes */

  /* Column centres of an n-column row, as a percentage of the row width. The tree rows
     have no column gap, so the centres sit exactly at (i + .5) / n. */
  function centres(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(+(((i + 0.5) / n) * 100).toFixed(3));
    return out;
  }

  /* Lines between two rows. Equal counts run straight down; otherwise every parent drops
     to a shared bus and every child hangs from it, which covers forks and merges alike. */
  function connector(from, to, label) {
    var up = centres(from), down = centres(to), d = '';
    if (from === to) {
      up.forEach(function (x) { d += 'M' + x + ' 0V100'; });
    } else {
      var all = up.concat(down);
      var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
      up.forEach(function (x) { d += 'M' + x + ' 0V50'; });
      d += 'M' + min + ' 50H' + max;
      down.forEach(function (x) { d += 'M' + x + ' 50V100'; });
    }
    return '<div class="tree__link' + (label ? ' tree__link--labelled' : '') + '">' +
             '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
               '<path d="' + d + '"/>' +
             '</svg>' +
             (label ? '<span class="tree__label">' + esc(label) + '</span>' : '') +
           '</div>';
  }

  function tree(p) {
    var rows = p.tree || [];
    if (!rows.length) return '';

    var stages = rows.map(function (row, i) {
      var nodes = row.nodes || [];
      var link = i > 0 ? connector((rows[i - 1].nodes || []).length, nodes.length, row.via) : '';
      var cells = nodes.map(function (n) {
        var cls = 'tree__node' +
                  (i === 0 ? ' tree__node--root' : '') +
                  (n.level === 'dev' || n.level === 'planned' ? ' tree__node--wip' : '');
        return '<li class="tree__cell">' +
                 '<div class="' + cls + '">' +
                   '<span class="tree__name">' + esc(n.name) + '</span>' +
                   (n.note ? '<span class="tree__note">' + esc(n.note) + '</span>' : '') +
                   statusChip(n.status, n.level) +
                 '</div>' +
               '</li>';
      }).join('');
      return '<li class="tree__stage">' + link +
               '<ul class="tree__row" style="--n:' + nodes.length + '">' + cells + '</ul>' +
             '</li>';
    }).join('');

    return '<figure class="tree">' +
             '<ol class="tree__rows" aria-label="' + esc(p.name) + ' development tree">' + stages + '</ol>' +
             (p.caption ? '<figcaption>' + esc(p.caption) + '</figcaption>' : '') +
           '</figure>';
  }

  function renderProgrammes(el, data) {
    el.innerHTML = (data.programmes || []).map(function (p) {
      var kicker = [p.platform, p.since ? 'Since ' + p.since : ''].filter(Boolean).join(' \u00b7 ');
      return '<article class="programme" id="' + esc(p.id) + '" aria-labelledby="' + esc(p.id) + '-title">' +
               '<div class="programme__head">' +
                 '<p class="kicker">' + esc(kicker) + '</p>' +
                 '<h2 id="' + esc(p.id) + '-title">' + esc(p.name) + '</h2>' +
                 paragraphs(p.summary) +
                 facts(p.facts) +
                 linkList(p.links) +
               '</div>' +
               tree(p) +
             '</article>';
    }).join('');
  }

  function renderProgrammeCards(el, data) {
    el.innerHTML = '<ul class="card-grid">' + (data.programmes || []).map(function (p) {
      return '<li class="card">' +
               '<p class="card__meta">' + esc(p.platform) + '</p>' +
               '<h3><a href="programmes.html#' + esc(p.id) + '">' + esc(p.name) + '</a></h3>' +
               '<p>' + esc(p.abstract) + '</p>' +
             '</li>';
    }).join('') + '</ul>';
  }

  function renderOtherDevelopment(el, data, firmware) {
    var byName = {};
    firmware.forEach(function (f) { byName[f.name] = f; });

    el.innerHTML = '<ul class="index-list">' + (data.others || []).map(function (name) {
      var f = byName[name];
      if (!f) {
        console.warn('[openpon] programmes.json "others" names "' + name + '", which is not in firmware.json');
        return '';
      }
      return '<li>' +
               '<a href="#fw-' + esc(slug(f.name)) + '">' + esc(f.name) + '</a>' +
               '<span class="index-list__meta">' +
                 '<span class="label label--accent">' + esc(f.technology) + '</span>' +
                 '<span class="label">' + esc(f.chipset) + '</span>' +
               '</span>' +
               '<span class="index-list__by">' + esc(f.authors) + '</span>' +
             '</li>';
    }).join('') + '</ul>';
  }

  /* --------------------------------------------------------- platforms */

  function renderPlatforms(el, list) {
    el.innerHTML = '<ul class="platform-grid">' + list.map(function (p) {
      var projects = (p.projects || []).map(function (pr) {
        var name = pr.url ? extLink(pr.url, pr.name) : esc(pr.name);
        return '<li>' +
                 '<span class="projects__name"><b>' + name + '</b>' +
                   (pr.note ? '<span>' + esc(pr.note) + '</span>' : '') +
                 '</span>' +
                 statusChip(pr.status, pr.level) +
               '</li>';
      }).join('');

      return '<li class="platform">' +
               '<div>' +
                 '<p class="platform__scope">' + esc(p.scope) + '</p>' +
                 '<h3>' + esc(p.name) + '</h3>' +
               '</div>' +
               '<p>' + esc(p.summary) + '</p>' +
               facts(p.specs) +
               (projects ? '<ul class="projects" aria-label="Projects">' + projects + '</ul>' : '') +
             '</li>';
    }).join('') + '</ul>';
  }

  /* ---------------------------------------------------------- firmware */

  function renderFirmware(el, list) {
    var sorted = list.slice().sort(function (a, b) {
      return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
    });

    el.innerHTML = '<ol class="catalogue">' + sorted.map(function (f) {
      var features = (f.features && f.features.length)
        ? '<ul class="checklist">' + f.features.map(function (x) {
            return '<li>' + esc(x) + '</li>';
          }).join('') + '</ul>'
        : '';

      var variants = (f.variants && f.variants.length)
        ? '<div class="table-wrap"><table class="table table--stack variants">' +
            '<caption>Builds</caption>' +
            '<thead><tr><th scope="col">Build</th><th scope="col">Status</th>' +
              '<th scope="col">Target</th><th scope="col">Base</th></tr></thead>' +
            '<tbody>' + f.variants.map(function (v) {
              return '<tr>' +
                       '<th scope="row">' + esc(v.name) + '</th>' +
                       '<td data-label="Status">' + statusChip(v.status, v.level) + '</td>' +
                       '<td data-label="Target">' + esc(v.target) + '</td>' +
                       '<td data-label="Base">' + esc(v.base) + '</td>' +
                     '</tr>';
            }).join('') + '</tbody>' +
          '</table></div>'
        : '';

      return '<li class="entry" id="fw-' + esc(slug(f.name)) + '">' +
               '<div>' +
                 '<h3 class="entry__name">' + esc(f.name) + '</h3>' +
                 '<div class="entry__meta">' +
                   '<span class="label label--accent">' + esc(f.technology) + '</span>' +
                   '<span class="label">' + esc(f.chipset) + '</span>' +
                 '</div>' +
               '</div>' +
               '<div class="entry__body">' +
                 '<p>' + esc(f.summary) + '</p>' +
                 '<p class="entry__by">Maintainers: <b>' + esc(f.authors) + '</b></p>' +
                 features + variants +
               '</div>' +
             '</li>';
    }).join('') + '</ol>';
  }

  /* --------------------------------------------------------------- map */

  /* Natural Earth 1, the projection tools/build-world-map.py drew the map with. The SVG
     carries the fit (data-k, data-tx, data-ty), so a lat/lon lands on the same spot. */
  function naturalEarth1(lon, lat) {
    var lam = lon * Math.PI / 180, phi = lat * Math.PI / 180;
    var phi2 = phi * phi, phi4 = phi2 * phi2;
    return [
      lam * (0.8707 - 0.131979 * phi2 + phi4 * (-0.013791 + phi4 * (0.003971 * phi2 - 0.001529 * phi4))),
      phi * (1.007226 + phi2 * (0.015085 + phi4 * (-0.044475 + 0.028874 * phi2 - 0.005916 * phi4)))
    ];
  }

  function renderMap(el, countries) {
    return fetchOnce('assets/world-map.svg', 'text').then(function (svgText) {
      el.innerHTML = svgText;
      var svg = $('svg', el);
      if (!svg) throw new Error('assets/world-map.svg has no <svg> root');

      var box = svg.viewBox.baseVal;
      var k = +svg.getAttribute('data-k');
      var tx = +svg.getAttribute('data-tx');
      var ty = +svg.getAttribute('data-ty');

      svg.setAttribute('role', 'img');
      svg.setAttribute('focusable', 'false');
      svg.setAttribute('aria-label', 'World map marking ' + countries.length +
        ' countries with reported deployments: ' +
        countries.map(function (c) { return c.name; }).join(', ') + '.');

      var pins = countries.map(function (c) {
        var path = svg.querySelector('path[data-cc="' + c.code + '"]');
        if (path) path.classList.add('is-reported');

        var x, y;
        if (typeof c.lat === 'number' && typeof c.lon === 'number') {
          var p = naturalEarth1(c.lon, c.lat);
          x = p[0] * k + tx;
          y = -p[1] * k + ty;
        } else if (path) {
          x = +path.getAttribute('data-lx');
          y = +path.getAttribute('data-ly');
        } else {
          console.warn('[openpon] no map position for "' + c.name + '": add lat and lon in countries.json');
          return '';
        }

        return '<li class="map-pin" data-cc="' + esc(c.code) + '" style="left:' +
                 (x / box.width * 100).toFixed(3) + '%;top:' + (y / box.height * 100).toFixed(3) + '%">' +
                 '<span class="map-pin__dot"></span>' +
                 '<span class="map-pin__label">' + esc(c.name) + '</span>' +
               '</li>';
      }).join('');

      el.insertAdjacentHTML('beforeend', '<ul class="map__pins" aria-hidden="true">' + pins + '</ul>');
    });
  }

  function renderRegions(el, countries) {
    var order = [], groups = {};
    countries.forEach(function (c) {
      var region = c.region || 'Other';
      if (!groups[region]) { groups[region] = []; order.push(region); }
      groups[region].push(c);
    });

    el.innerHTML = '<div class="regions">' + order.map(function (region) {
      var items = groups[region];
      return '<section class="region" aria-labelledby="region-' + esc(slug(region)) + '">' +
               '<h3 id="region-' + esc(slug(region)) + '">' + esc(region) +
                 '<span>' + items.length + (items.length === 1 ? ' country' : ' countries') + '</span>' +
               '</h3>' +
               '<ul>' + items.map(function (c) {
                 var ops = (c.operators && c.operators.length)
                   ? '<p class="country__ops">' + esc(c.operators.join(', ')) + '</p>'
                   : '';
                 return '<li class="country" data-cc="' + esc(c.code) + '">' +
                          '<span class="country__code">' + esc(c.code) + '</span>' +
                          '<div><p class="country__name">' + esc(c.name) + '</p>' + ops + '</div>' +
                        '</li>';
               }).join('') + '</ul>' +
             '</section>';
    }).join('') + '</div>';
  }

  /* One country highlighted at a time, across its pin, its shape and its list entry. */
  function initMapHighlight() {
    var current = null;
    var selector = '.map-pin[data-cc], .map-land path.is-reported, .country[data-cc]';

    function set(code) {
      if (code === current) return;
      if (current) {
        $$('.is-active[data-cc="' + current + '"]').forEach(function (n) { n.classList.remove('is-active'); });
      }
      current = code;
      if (code) {
        $$('.map-pin[data-cc="' + code + '"], .map-land path.is-reported[data-cc="' + code + '"], .country[data-cc="' + code + '"]')
          .forEach(function (n) { n.classList.add('is-active'); });
      }
    }

    document.addEventListener('mouseover', function (e) {
      var hit = e.target && e.target.closest ? e.target.closest(selector) : null;
      set(hit ? hit.getAttribute('data-cc') : null);
    });
  }

  /* ------------------------------------------------------ field results */

  function renderResults(el, data) {
    var highlights = (data.highlights || []).map(function (h) {
      var steps = (h.milestones || []).map(function (m) {
        return '<li>' +
                 '<span class="timeline__when">' + esc(m.date) + '</span>' +
                 '<p>' + esc(m.text) + (m.url ? ' ' + extLink(m.url, m.link || 'Source') : '') + '</p>' +
               '</li>';
      }).join('');

      return '<article class="result">' +
               '<div class="result__head">' +
                 (h.country ? '<p class="kicker">' + esc(h.country) + '</p>' : '') +
                 '<h3>' + esc(h.title) + '</h3>' +
                 '<p>' + esc(h.summary) + '</p>' +
                 (steps ? '<ol class="timeline">' + steps + '</ol>' : '') +
                 linkList(h.links) +
               '</div>' +
               (h.image ? figure(h.image) : '') +
             '</article>';
    }).join('');

    var stories = (data.stories || []).map(function (s) {
      var note = '';
      if (s.note) note = s.noteUrl ? extLink(s.noteUrl, s.note) : '<span>' + esc(s.note) + '</span>';
      return '<li><div>' +
               extLink(s.url, s.title) +
               '<p class="stories__meta"><span>' + esc(s.site) + '</span>' + note + '</p>' +
             '</div></li>';
    }).join('');

    var source = data.source
      ? '<a class="link-arrow" href="' + esc(data.source.url) + '" rel="external">' + esc(data.source.label) + '</a>'
      : '';

    el.innerHTML = highlights +
      (stories
        ? '<div class="subhead"><h3>Success stories</h3>' + source + '</div>' +
          '<ol class="stories">' + stories + '</ol>'
        : '');
  }

  /* ------------------------------------------------------ host hardware */

  var COMPAT_LEVEL = { full: 'stable', good: 'beta', open: 'dev' };

  function renderHardware(el, list) {
    var lead = list.filter(function (d) { return d.featured; });
    var rest = list.filter(function (d) { return !d.featured; });

    var leadHtml = lead.map(function (d) {
      var pick = d.recommended
        ? '<p class="hardware-pick"><b>Recommended: ' + esc(d.recommended.model) + '.</b> ' +
            esc(d.recommended.note.charAt(0).toUpperCase() + d.recommended.note.slice(1)) + '</p>'
        : '';
      var features = (d.features && d.features.length)
        ? '<ul class="checklist">' + d.features.map(function (x) {
            return '<li>' + esc(x) + '</li>';
          }).join('') + '</ul>'
        : '';
      return '<article class="hardware-lead">' +
               '<div>' +
                 '<h3>' + esc(d.vendor) + statusChip(d.compatibility, COMPAT_LEVEL[d.level]) + '</h3>' +
                 (d.summary ? '<p>' + esc(d.summary) + '</p>' : '') +
                 pick +
               '</div>' +
               features +
             '</article>';
    }).join('');

    var restHtml = rest.length
      ? '<div class="table-wrap hardware-list"><table class="table table--stack">' +
          '<thead><tr><th scope="col">Host</th><th scope="col">Compatibility</th><th scope="col">Notes</th></tr></thead>' +
          '<tbody>' + rest.map(function (d) {
            return '<tr>' +
                     '<th scope="row">' + esc(d.vendor) + '</th>' +
                     '<td data-label="Compatibility">' + statusChip(d.compatibility, COMPAT_LEVEL[d.level]) + '</td>' +
                     '<td data-label="Notes">' + esc(d.notes) + '</td>' +
                   '</tr>';
          }).join('') + '</tbody>' +
        '</table></div>'
      : '';

    el.innerHTML = leadHtml + restHtml;
  }

  /* --------------------------------------------------------- suppliers */

  /* How much of the job a listing takes on. Rank orders a region, turnkey first. A vendor
     with no tier renders without a badge and sorts last. */
  var SUPPLIER_TIERS = {
    msp:       { label: 'Managed IT \u00b7 MSP', rank: 0 },
    trade:     { label: 'Trade supply',          rank: 1 },
    community: { label: 'Community supply',      rank: 2 }
  };

  function renderSuppliers(el, regions) {
    el.innerHTML = '<div class="supplier-regions">' + regions.map(function (region) {
      /* Sorted here so the file can stay in whatever order reads best. Array.sort is
         stable, so the authored order survives within a tier. */
      var vendors = region.vendors.slice().sort(function (a, b) {
        var ra = (SUPPLIER_TIERS[a.tier] || {}).rank;
        var rb = (SUPPLIER_TIERS[b.tier] || {}).rank;
        return (ra === undefined ? 99 : ra) - (rb === undefined ? 99 : rb);
      });

      var items = vendors.map(function (v) {
        var tier = v.tier ? SUPPLIER_TIERS[v.tier] : null;
        if (v.tier && !tier) {
          console.warn('[openpon] unknown supplier tier "' + v.tier + '" on "' + v.name +
                       '": expected one of ' + Object.keys(SUPPLIER_TIERS).join(', '));
        }

        var contact = '';
        if (v.contact) {
          contact += '<span>' + esc(v.contact.type) + '</span>' +
                     (v.contact.url ? extLink(v.contact.url, v.contact.value) : esc(v.contact.value));
        }
        if (v.website) contact += extLink(v.website, v.website.replace(/^https?:\/\//, '').replace(/\/$/, ''));

        var commitments = (v.commitments && v.commitments.length)
          ? '<ul class="checklist">' + v.commitments.map(function (c) {
              return '<li>' + esc(c) + '</li>';
            }).join('') + '</ul>'
          : '';

        return '<li class="supplier">' +
                 (tier ? '<span class="tier tier--' + esc(v.tier) + '">' + esc(tier.label) + '</span>' : '') +
                 '<h4>' + esc(v.name) + '</h4>' +
                 '<p>' + esc(v.role) + '</p>' +
                 commitments +
                 (contact ? '<p class="supplier__contact">' + contact + '</p>' : '') +
               '</li>';
      }).join('');

      return '<section class="supplier-region" aria-labelledby="supply-' + esc(slug(region.country)) + '">' +
               '<h3 id="supply-' + esc(slug(region.country)) + '">' +
                 '<span class="country__code">' + esc(region.code) + '</span>' + esc(region.country) +
               '</h3>' +
               '<ul class="suppliers">' + items + '</ul>' +
             '</section>';
    }).join('') + '</div>';
  }

  /* ------------------------------------------------------------ people */

  function person(p) {
    var place = p.country || 'Open PON contributor';
    var links = '';
    if (p.github) {
      links += '<a href="' + esc(p.github) + '" rel="external">' + GITHUB_ICON +
               esc(p.github.replace(/^https?:\/\/(www\.)?github\.com\//, '@')) + '</a>';
    }
    if (p.community) links += '<span class="muted">' + esc(p.community) + '</span>';

    return '<li class="person">' +
             '<h4 class="person__name">' + esc(p.name) +
               (p.formerly ? ' <span class="person__former">(formerly ' + esc(p.formerly) + ')</span>' : '') +
             '</h4>' +
             '<p class="person__place">' + esc(place) + '</p>' +
             '<p class="person__focus">' + esc(p.focus) + '</p>' +
             '<p class="person__roles">' + esc((p.roles || []).join(' \u00b7 ')) + '</p>' +
             (links ? '<p class="person__links">' + links + '</p>' : '') +
           '</li>';
  }

  function renderPeople(el, list) {
    var isLead = function (p) { return (p.roles || []).some(function (r) { return /lead/i.test(r); }); };
    var leads = list.filter(isLead);
    var others = list.filter(function (p) { return !isLead(p); });

    el.innerHTML =
      '<div class="subhead"><h3>Programme leads</h3><span class="muted small">' + leads.length + ' people</span></div>' +
      '<ul class="directory">' + leads.map(person).join('') + '</ul>' +
      '<div class="subhead"><h3>Developers, testers and reverse engineers</h3><span class="muted small">' + others.length + ' people</span></div>' +
      '<ul class="directory">' + others.map(person).join('') + '</ul>';
  }

  /* ----------------------------------------------------- organisations */

  function renderOrganisations(el, list) {
    el.innerHTML =
      '<div class="table-wrap"><table class="table table--stack org-table">' +
        '<thead><tr><th scope="col">Organisation</th><th scope="col">Country</th>' +
          '<th scope="col">ASN</th><th scope="col">Role</th></tr></thead>' +
        '<tbody>' + list.map(function (c) {
          var name = c.website ? extLink(c.website, c.name) : esc(c.name);
          return '<tr>' +
                   '<th scope="row">' + name + '</th>' +
                   '<td data-label="Country">' + esc(c.country) + '</td>' +
                   '<td data-label="ASN">' + (c.asn ? '<span class="label">' + esc(c.asn) + '</span>' : '') + '</td>' +
                   '<td data-label="Role">' + esc(c.role) + '</td>' +
                 '</tr>';
        }).join('') + '</tbody>' +
      '</table></div>';
  }

  /* ------------------------------------------------------- half-bridge */

  function renderHalfBridge(el, data) {
    el.innerHTML =
      '<div class="table-wrap"><table class="table table--stack availability">' +
        '<caption class="visually-hidden">PPPoE Half-Bridge availability by platform</caption>' +
        '<thead><tr><th scope="col">Equipment</th><th scope="col">Firmware</th>' +
          '<th scope="col">Type</th><th scope="col">Status</th></tr></thead>' +
        '<tbody>' + (data.platforms || []).map(function (p) {
          return '<tr>' +
                   '<th scope="row">' + esc(p.equipment) + '</th>' +
                   '<td data-label="Firmware">' + (p.firmware ? esc(p.firmware) : '<span class="muted">Not yet assigned</span>') + '</td>' +
                   '<td data-label="Type">' + esc(p.type) + '</td>' +
                   '<td data-label="Status">' +
                     (p.available ? statusChip('Available', 'available') : statusChip('Not yet available', 'pending')) +
                   '</td>' +
                 '</tr>';
        }).join('') + '</tbody>' +
      '</table></div>' +
      (data.updated ? '<p class="section-foot">Availability as of ' + esc(data.updated) + '.</p>' : '');
  }

  function renderHalfBridgeSummary(el, data) {
    var name = function (p) { return p.equipment + (p.firmware ? ' (' + p.firmware + ')' : ''); };
    var ready = (data.platforms || []).filter(function (p) { return p.available; });
    var later = (data.platforms || []).filter(function (p) { return !p.available; });
    el.innerHTML =
      '<dl class="facts">' +
        '<dt>Available</dt><dd>' + esc(ready.map(name).join(', ')) + '</dd>' +
        '<dt>Not yet</dt><dd>' + esc(later.map(function (p) { return p.equipment; }).join(', ')) + '</dd>' +
      '</dl>';
  }

  /* --------------------------------------------------------- registry */

  var RENDERERS = {
    'news':               { files: ['news.json'],                       fn: renderNews },
    'news-latest':        { files: ['news.json'],                       fn: renderNewsLatest },
    'programmes':         { files: ['programmes.json'],                 fn: renderProgrammes },
    'programme-cards':    { files: ['programmes.json'],                 fn: renderProgrammeCards },
    'other-development':  { files: ['programmes.json', 'firmware.json'], fn: renderOtherDevelopment },
    'platforms':          { files: ['platforms.json'],                  fn: renderPlatforms },
    'firmware':           { files: ['firmware.json'],                   fn: renderFirmware },
    'map':                { files: ['countries.json'],                  fn: renderMap },
    'regions':            { files: ['countries.json'],                  fn: renderRegions },
    'results':            { files: ['achievements.json'],               fn: renderResults },
    'hardware':           { files: ['devices.json'],                    fn: renderHardware },
    'suppliers':          { files: ['suppliers.json'],                  fn: renderSuppliers },
    'people':             { files: ['people.json'],                     fn: renderPeople },
    'organisations':      { files: ['companies.json'],                  fn: renderOrganisations },
    'halfbridge':         { files: ['halfbridge.json'],                 fn: renderHalfBridge },
    'halfbridge-summary': { files: ['halfbridge.json'],                 fn: renderHalfBridgeSummary }
  };

  /* Counters filled from the length of a data file. */
  var STATS = {
    countries: 'countries.json',
    firmware:  'firmware.json',
    people:    'people.json',
    devices:   'devices.json'
  };

  function fail(el, files) {
    el.innerHTML = '<p class="data-error">Could not load ' + files.map(function (f) {
      return '<code>data/' + esc(f) + '</code>';
    }).join(', ') + '. This site loads its content over HTTP. To view it locally, serve ' +
      'the folder with <code>python -m http.server</code>.</p>';
  }

  function renderBlock(el) {
    var name = el.getAttribute('data-render');
    var entry = RENDERERS[name];
    if (!entry) {
      console.warn('[openpon] no renderer named "' + name + '"');
      return Promise.resolve();
    }
    el.setAttribute('aria-busy', 'true');
    return Promise.all(entry.files.map(loadData))
      .then(function (sets) { return entry.fn.apply(null, [el].concat(sets)); })
      .catch(function (err) {
        console.error('[openpon] ' + name, err);
        fail(el, entry.files);
      })
      .then(function () { el.removeAttribute('aria-busy'); });
  }

  /* ------------------------------------------------------- behaviours */

  function initNav() {
    var toggle = $('.nav-toggle');
    var nav = $('#site-nav');
    if (!toggle || !nav) return;

    function close() {
      nav.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    }

    toggle.addEventListener('click', function () {
      var open = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        close();
        toggle.focus();
      }
    });

    var wide = window.matchMedia('(min-width: 1001px)');
    var onChange = function () { if (wide.matches) close(); };
    if (wide.addEventListener) wide.addEventListener('change', onChange);
    else if (wide.addListener) wide.addListener(onChange);
  }

  /* An anchor into rendered content (programmes.html#nijika) has nothing to scroll to
     on load. Once rendering is done, go there, unless the reader has already scrolled. */
  function scrollToPendingHash(hash) {
    if (!hash || window.scrollY > 40) return;
    var target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (target) target.scrollIntoView();
  }

  function init() {
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

    initNav();
    initMapHighlight();

    var hash = location.hash;
    var pendingHash = hash && !document.getElementById(decodeURIComponent(hash.slice(1))) ? hash : '';

    var jobs = $$('[data-render]').map(renderBlock);

    $$('[data-stat]').forEach(function (el) {
      var file = STATS[el.getAttribute('data-stat')];
      if (!file) return;
      loadData(file).then(function (list) { el.textContent = list.length; })
        .catch(function () { /* the block that uses the file reports the error */ });
    });

    Promise.all(jobs).then(function () { scrollToPendingHash(pendingHash); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
