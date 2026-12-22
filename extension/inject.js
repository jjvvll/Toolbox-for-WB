// Functions that run inside the page being edited. They're passed to chrome.scripting.executeScript, so each
// must stand alone (no outside variables). Shared by the panel and the background worker (which re-applies
// saved work when a page reloads).

/** Puts CSS in a <style id> at the end of <head>, so it wins over the site's own rules of equal weight. "" removes it. */
function tbApplyStyle(id, css) {
  var el = document.getElementById(id);
  if (!css) {
    if (el) el.remove();
    return;
  }
  var host = document.head || document.documentElement;
  if (!el) {
    el = document.createElement("style");
    el.id = id;
    el.setAttribute("data-toolbox", "1");
  }
  if (el.textContent !== css) el.textContent = css;
  if (el.parentNode !== host || el.nextElementSibling) host.appendChild(el);
}

/**
 * Defines the palette's :root variables the page doesn't have. A design uses var(--typography-light), var(--primary-dark)
 * and so on; where the site doesn't define one, the property is dropped and the HTML shows unstyled. Variables the page
 * already defines are never touched.
 */
function tbFillRoot(vars) {
  var cs = getComputedStyle(document.documentElement);
  var out = "";
  Object.keys(vars || {}).forEach(function (name) {
    if (/^--[\w-]+$/.test(name) && !cs.getPropertyValue(name).trim() && !/[{};]/.test(vars[name])) out += name + ":" + vars[name] + ";";
  });
  var el = document.getElementById("toolbox-root-fallback");
  if (!out) {
    if (el) el.remove();
    return 0;
  }
  var css = ":root{" + out + "}";
  if (!el) {
    el = document.createElement("style");
    el.id = "toolbox-root-fallback";
    el.setAttribute("data-toolbox", "1");
    (document.head || document.documentElement).prepend(el);
  }
  if (el.textContent !== css) el.textContent = css;
  return out.split(";").length - 1;
}

/**
 * Finds a Luxury Presence element on the page by its data-el-id (the section carries it), or failing that by its
 * known markup. Returns what it found, for the panel's "detected" line.
 */
function tbDetect(elId, fallbackSelectors, descSelector) {
  var section = document.querySelector('[data-el-id="' + elId + '"]');
  var by = "id";
  if (!section) {
    by = "markup";
    for (var i = 0; i < (fallbackSelectors || []).length && !section; i++) {
      var hit = document.querySelector(fallbackSelectors[i]);
      section = hit && (hit.closest("section") || hit);
    }
  }
  if (!section) return { found: false };
  return { found: true, by: by, hasDescription: !!section.querySelector(descSelector), sectionId: section.id || "" };
}

/** Takes back whatever tbInsertHtml did for this key. */
function tbRemoveInsert(key) {
  document.querySelectorAll('[data-toolbox-insert="' + key + '"]').forEach(function (e) { e.remove(); });
  document.querySelectorAll('[data-toolbox-hidden="' + key + '"]').forEach(function (e) { e.removeAttribute("data-toolbox-hidden"); });
  var filled = document.querySelector('[data-toolbox-fill="' + key + '"]');
  if (filled) {
    var saved = window.__tbOriginal && window.__tbOriginal[key];
    if (typeof saved === "string") filled.innerHTML = saved;
    filled.removeAttribute("data-toolbox-fill");
  }
  document.querySelectorAll('[data-toolbox-scaffold="' + key + '"]').forEach(function (e) { e.remove(); });
  document.querySelectorAll('[data-toolbox-added="' + key + '"]').forEach(function (e) { e.remove(); });
}

/** Puts HTML into the page next to (or in) the element matching the selector. position: fill | start | end | before | after | replace */
function tbInsertHtml(o) {
  // (Same as tbRemoveInsert: each function is sent to the page on its own, so it can't call the other.)
  document.querySelectorAll('[data-toolbox-insert="' + o.key + '"]').forEach(function (e) { e.remove(); });
  document.querySelectorAll('[data-toolbox-hidden="' + o.key + '"]').forEach(function (e) { e.removeAttribute("data-toolbox-hidden"); });
  var filled = document.querySelector('[data-toolbox-fill="' + o.key + '"]');
  if (filled) {
    var original = window.__tbOriginal && window.__tbOriginal[o.key];
    if (typeof original === "string") filled.innerHTML = original;
    filled.removeAttribute("data-toolbox-fill");
  }
  var target;
  try {
    if (o.scaffold) {
      // The page has no empty section to put it in (and a real one is never overwritten): add our own, right after the opening, and reuse it next time.
      var sec = document.querySelector('[data-toolbox-scaffold="' + o.key + '"]');
      if (!sec) {
        var box = document.createElement('template');
        box.innerHTML = o.scaffold === 'boxed-text'
          ? '<section class="solid-section is-font-color-light is-background-color-dark" data-toolbox-scaffold="' + o.key + '"><div class="boxed-text lp-vertical-paddings redesign"><div class="lp-container"><div class="boxed-text__description"></div></div></div></section>'
          : '<section class="solid-section is-font-color-dark is-background-color-light" data-toolbox-scaffold="' + o.key + '"><div class="full-bleed-cta lp-vertical-paddings" style="--titleTextColor: rgba(24, 19, 17, 1);"><div class="full-bleed-cta__container"><div class="full-bleed-cta__description"></div></div></div></section>';
        sec = box.content.firstElementChild;
        var opening = document.querySelector('.opening-with-search, .opening-search');
        var after = (opening && opening.closest('section')) || null;
        if (after) after.after(sec);
        else {
          var first = document.querySelector('main section, section');
          if (first) first.after(sec); else document.body.prepend(sec);
        }
      }
      target = sec.querySelector(o.selector);
    } else if (o.elId) {
      // The element is found by its id, then the description inside it. If the section has no description (the builder
      // leaves it out when empty), one is added where the builder puts it. The description itself is never removed.
      var host = document.querySelector('[data-el-id="' + o.elId + '"]');
      for (var k = 0; !host && k < (o.fallback || []).length; k++) {
        var f = document.querySelector(o.fallback[k]);
        host = f && (f.closest('section') || f);
      }
      if (!host) return { ok: false, message: 'This page has no ' + (o.label || 'opening') + ' (looked for its element id).' };
      target = host.querySelector(o.selector);
      if (!target && o.ensureParent) {
        var parent = host.querySelector(o.ensureParent);
        if (parent) {
          target = document.createElement('div');
          target.className = o.ensureClass || '';
          target.setAttribute('data-toolbox-added', o.key);
          parent.appendChild(target);
        }
      }
    } else target = document.querySelector(o.selector);
  } catch (e) {
    return { ok: false, message: "That isn't a valid selector." };
  }
  if (!target) return { ok: false, message: "Nothing on this page matches " + o.selector };
  // The page's own title and pretitle (the heading design brings its own) are hidden, and shown again on removal.
  if (o.hide && o.hide.length) {
    var scope = (o.elId && document.querySelector('[data-el-id="' + o.elId + '"]')) || target.closest("section") || document;
    o.hide.forEach(function (sel) {
      try {
        scope.querySelectorAll(sel).forEach(function (e) { e.setAttribute("data-toolbox-hidden", o.key); });
      } catch (e) {}
    });
    if (!document.getElementById("toolbox-hide-rule")) {
      var hideRule = document.createElement("style");
      hideRule.id = "toolbox-hide-rule";
      hideRule.textContent = "[data-toolbox-hidden]{display:none!important}";
      (document.head || document.documentElement).appendChild(hideRule);
    }
  }
  var tpl = document.createElement("template");
  tpl.innerHTML = String(o.html).trim();
  if (o.position === "fill") {
    window.__tbOriginal = window.__tbOriginal || {};
    window.__tbOriginal[o.key] = target.innerHTML;
    target.setAttribute("data-toolbox-fill", o.key);
    var inner = document.createElement("div");
    inner.setAttribute("data-toolbox-insert", o.key);
    inner.style.display = "contents";
    inner.appendChild(tpl.content);
    target.replaceChildren(inner);
    return { ok: true };
  }
  var wrap = document.createElement("div");
  wrap.setAttribute("data-toolbox-insert", o.key);
  wrap.style.display = "contents";
  wrap.appendChild(tpl.content);
  if (o.position === "start") target.prepend(wrap);
  else if (o.position === "end") target.append(wrap);
  else if (o.position === "after") target.after(wrap);
  else {
    target.before(wrap);
    if (o.position === "replace") {
      target.setAttribute("data-toolbox-hidden", o.key);
      var rule = document.getElementById("toolbox-hide-rule");
      if (!rule) {
        rule = document.createElement("style");
        rule.id = "toolbox-hide-rule";
        rule.textContent = "[data-toolbox-hidden]{display:none!important}";
        (document.head || document.documentElement).appendChild(rule);
      }
    }
  }
  return { ok: true };
}

/** Lets you click an element on the page; its selector is sent back to the panel. Esc cancels. */
function tbPick(kind) {
  if (window.__tbPicking) return;
  window.__tbPicking = true;
  var box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #3f8fd8;background:rgba(63,143,216,.16);left:0;top:0;width:0;height:0";
  var tip = document.createElement("div");
  tip.textContent = "Click the element to use. Up/Down arrows: parent/child. Esc cancels.";
  tip.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;left:50%;top:12px;transform:translateX(-50%);background:#1f2226;color:#e9ebee;font:600 13px system-ui;padding:6px 12px;border-radius:6px";
  document.documentElement.append(box, tip);
  var current = null;
  function selectorOf(el) {
    var id = el.id && !/\d{4,}/.test(el.id) ? "#" + CSS.escape(el.id) : "";
    if (id && document.querySelectorAll(id).length === 1) return id;
    var parts = [];
    for (var cur = el, depth = 0; cur && cur.nodeType === 1 && cur !== document.body && depth < 6; depth++, cur = cur.parentElement) {
      var p = cur.tagName.toLowerCase();
      var cls = Array.prototype.filter.call(cur.classList, function (c) { return !/^(is-|js-|active|open|show|slick|swiper|splide)/.test(c); }).slice(0, 2);
      if (cls.length) p += "." + cls.map(function (c) { return CSS.escape(c); }).join(".");
      var par = cur.parentElement;
      if (par && Array.prototype.filter.call(par.children, function (s) { return s.matches(p); }).length > 1) p += ":nth-child(" + (Array.prototype.indexOf.call(par.children, cur) + 1) + ")";
      parts.unshift(p);
      var joined = parts.join(" > ");
      try {
        if (document.querySelectorAll(joined).length === 1) return joined;
      } catch (e) { /* keep climbing */ }
    }
    return parts.join(" > ");
  }
  function stop() {
    document.removeEventListener("mousemove", move, true);
    document.removeEventListener("click", click, true);
    document.removeEventListener("keydown", key, true);
    box.remove();
    tip.remove();
    window.__tbPicking = false;
  }
  function move(e) {
    var under = document.elementFromPoint(e.clientX, e.clientY);
    if (!under || under === current) return;
    current = under;
    trail = [];
    if (!current) return;
    var r = current.getBoundingClientRect();
    box.style.left = r.left + "px";
    box.style.top = r.top + "px";
    box.style.width = r.width + "px";
    box.style.height = r.height + "px";
  }
  function click(e) {
    e.preventDefault();
    e.stopPropagation();
    var el = current || e.target;
    stop();
    chrome.runtime.sendMessage({ type: kind || "picked", selector: selectorOf(el) });
  }
  function show() {
    var r = current.getBoundingClientRect();
    box.style.left = r.left + "px";
    box.style.top = r.top + "px";
    box.style.width = r.width + "px";
    box.style.height = r.height + "px";
  }
  var trail = [];
  function key(e) {
    if (e.key === "Escape") {
      stop();
      chrome.runtime.sendMessage({ type: kind || "picked", selector: "" });
    } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && current) {
      e.preventDefault();
      if (e.key === "ArrowUp" && current.parentElement && current.parentElement !== document.documentElement) {
        trail.push(current);
        current = current.parentElement;
      } else if (e.key === "ArrowDown" && trail.length) current = trail.pop();
      show();
    }
  }
  document.addEventListener("mousemove", move, true);
  document.addEventListener("click", click, true);
  document.addEventListener("keydown", key, true);
}

/**
 * Reads one element for an AI: its cleaned HTML and every CSS rule that touches it or anything inside it,
 * plus the custom properties (variables) those rules use. Self-contained (it runs inside the page).
 * extra = [{ href, text }]: stylesheets the page blocks from scripts, fetched by the panel.
 * Returns { ok, html, css, vars, blocked: [hrefs the page would not let us read], notes: [...] }.
 */
function tbCapture(selector, extra) {
  var root;
  try { root = document.querySelector(selector); } catch (e) { root = null; }
  if (!root) return { ok: false, message: "That element isn't on the page any more (selector: " + selector + ")." };
  var notes = [];
  var blocked = [];
  var helpers = [];

  // ---- HTML ----
  var clone = root.cloneNode(true);
  Array.prototype.forEach.call(clone.querySelectorAll("script, noscript, style, link, template"), function (n) { n.remove(); });
  var all = [clone].concat(Array.prototype.slice.call(clone.querySelectorAll("*")));
  var LIMIT = 1500;
  if (all.length > LIMIT) {
    notes.push("The element holds " + all.length + " tags; HTML was cut after " + LIMIT + ".");
    all.slice(LIMIT).forEach(function (n) { if (n.parentNode) n.remove(); });
    all = all.slice(0, LIMIT);
  }
  all.forEach(function (n) {
    Array.prototype.slice.call(n.attributes).forEach(function (a) {
      var name = a.name;
      if (/^on/i.test(name) || name === "integrity" || name === "nonce" || name === "crossorigin" || name === "srcset" || name === "sizes" || name === "data-srcset") n.removeAttribute(name);
      else if (a.value.length > 300 && /^(data:|blob:)/i.test(a.value)) n.setAttribute(name, a.value.slice(0, 30) + "…(long data removed)");
      else if (a.value.length > 600 && name !== "d" && name !== "points") n.setAttribute(name, a.value.slice(0, 600) + "…");
    });
    if (n.tagName === "svg" || n.tagName === "SVG") {
      var paths = n.querySelectorAll("path");
      Array.prototype.forEach.call(paths, function (p) {
        var d = p.getAttribute("d") || "";
        if (d.length > 200) p.setAttribute("d", d.slice(0, 120) + "…(path shortened)");
      });
    }
  });
  var html = clone.outerHTML.replace(/<!--[\s\S]*?-->/g, "").replace(/\n\s*\n+/g, "\n");
  html = html.replace(/>\s+</g, ">\n<").replace(/[ \t]{2,}/g, " ");

  // ---- CSS ----
  var nodes = [root].concat(Array.prototype.slice.call(root.querySelectorAll("*")));
  var STATE = /::?(before|after|first-line|first-letter|placeholder|selection|marker|backdrop|hover|active|focus|focus-within|focus-visible|visited|link|target|checked|disabled|-webkit-[a-z-]+|-moz-[a-z-]+)(\([^)]*\))?/gi;
  function splitSelectors(text) {
    var out = [], depth = 0, cur = "";
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      if (c === "," && depth === 0) { out.push(cur); cur = ""; } else cur += c;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }
  function touches(selectorText) {
    var list = splitSelectors(selectorText);
    for (var i = 0; i < list.length; i++) {
      var sel = list[i].replace(STATE, "").trim();
      if (!sel) sel = "*";
      if (/^(:root|html|body)\b/.test(sel) && !/\.|#/.test(sel)) continue; // page-wide rules: only their variables matter, handled below
      try {
        if (root.matches(sel) || root.querySelector(sel)) return true;
      } catch (e) { /* a selector this browser can't parse */ }
    }
    return false;
  }
  var out = [];
  function walk(rules, depthTag) {
    var kept = [];
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      var t = r.constructor && r.constructor.name;
      if (r.selectorText !== undefined && r.style) {
        if (touches(r.selectorText)) kept.push(r.cssText);
      } else if (r.cssRules && r.conditionText !== undefined) {
        var inner = walk(r.cssRules);
        if (inner.length) kept.push((r.cssText.split("{")[0].trim()) + " {\n" + inner.map(function (x) { return "  " + x.replace(/\n/g, "\n  "); }).join("\n") + "\n}");
      } else if (r.cssRules && /^@layer|CSSLayerBlockRule/.test(t + r.cssText.slice(0, 6))) {
        var inner2 = walk(r.cssRules);
        if (inner2.length) kept.push(r.cssText.split("{")[0].trim() + " {\n" + inner2.map(function (x) { return "  " + x; }).join("\n") + "\n}");
      } else if (r.cssText && /^@(keyframes|-webkit-keyframes)/.test(r.cssText)) {
        helpers.push(r);
      } else if (r.cssText && /^@font-face/.test(r.cssText)) {
        helpers.push(r);
      }
    }
    return kept;
  }
  var sheets = Array.prototype.slice.call(document.styleSheets);
  var temp = [];
  (extra || []).forEach(function (x) {
    var st = document.createElement("style");
    st.media = "not all";
    st.textContent = x.text;
    (document.head || document.documentElement).appendChild(st);
    temp.push(st);
    st.__tbHref = x.href;
    sheets.push(st.sheet);
  });
  var seen = {};
  sheets.forEach(function (sheet) {
    var rules;
    try { rules = sheet.cssRules; } catch (e) { rules = null; }
    if (!rules) {
      if (sheet.href && !seen[sheet.href]) { seen[sheet.href] = 1; blocked.push(sheet.href); }
      return;
    }
    if (sheet.ownerNode && sheet.ownerNode.id && /^toolbox-/.test(sheet.ownerNode.id)) return; // our own styles
    var kept = walk(rules);
    if (!kept.length) return;
    var name = sheet.href || (sheet.ownerNode && sheet.ownerNode.__tbHref) || "inline <style>";
    out.push("/* from " + name + " */\n" + kept.join("\n"));
  });
  temp.forEach(function (st) { st.remove(); });
  // a blocked sheet we already supplied text for is no longer blocked
  if (extra && extra.length) blocked = blocked.filter(function (h) { return !extra.some(function (x) { return x.href === h; }); });

  var css = out.join("\n\n");

  // animations and fonts the captured CSS refers to
  var extras = [];
  helpers.forEach(function (r) {
    var txt = r.cssText;
    if (/^@font-face/.test(txt)) {
      var fam = (txt.match(/font-family:\s*["']?([^;"']+)/) || [])[1];
      if (fam && css.indexOf(fam.trim()) !== -1) extras.push(txt.replace(/url\(([^)]{200,})\)/g, "url(…)"));
    } else {
      var kf = (txt.match(/^@(?:-webkit-)?keyframes\s+([^\s{]+)/) || [])[1];
      if (kf && css.indexOf(kf) !== -1) extras.push(txt);
    }
  });
  if (extras.length) css += "\n\n/* fonts and animations used above */\n" + extras.join("\n");

  // variables the rules use, with their value on this element
  var used = {};
  var re = /var\(\s*(--[\w-]+)/g, m;
  while ((m = re.exec(css))) used[m[1]] = 1;
  var cs = getComputedStyle(root);
  var vars = Object.keys(used).map(function (k) {
    return "  " + k + ": " + (cs.getPropertyValue(k).trim() || "(not defined on this element)") + ";";
  });

  // how the element looks right now, for what the rules above can't say (inherited, inline, JS-set)
  var look = ["display", "position", "width", "height", "color", "background-color", "font-family", "font-size", "font-weight", "line-height", "text-align", "border-radius"].map(function (p) {
    return "  " + p + ": " + cs.getPropertyValue(p) + ";";
  });
  var rect = root.getBoundingClientRect();
  var parent = root.parentElement;
  return {
    ok: true,
    selector: selector,
    elId: root.getAttribute("data-el-id") || "",
    page: location.href,
    html: html,
    css: css,
    vars: vars.join("\n"),
    look: look.join("\n"),
    size: Math.round(rect.width) + " x " + Math.round(rect.height),
    parent: parent ? parent.tagName.toLowerCase() + (parent.className && typeof parent.className === "string" ? "." + parent.className.trim().split(/\s+/).slice(0, 3).join(".") : "") : "",
    tags: all.length,
    blocked: blocked,
    notes: notes,
  };
}

/**
 * Lists the page's main blocks (header, sections, gallery, footer, forms…) with a name, a selector and how deep
 * they sit inside each other. Self-contained (it runs inside the page).
 */
function tbScan() {
  var TAGS = /^(HEADER|NAV|SECTION|FOOTER|ASIDE|ARTICLE|FORM|FIGURE)$/;
  var HINT = /hero|opening|banner|gallery|profile|about|contact|footer|header|menu|nav|cta|testimonial|review|service|team|search|slider|carousel|intro|feature|faq|pricing|logo/i;
  var SKIP = /^(SCRIPT|STYLE|LINK|META|NOSCRIPT|TEMPLATE|HEAD|SVG|PATH|BR|HR)$/;
  function selectorOf(el) {
    var id = el.id && !/\d{4,}/.test(el.id) ? "#" + CSS.escape(el.id) : "";
    if (id && document.querySelectorAll(id).length === 1) return id;
    var parts = [];
    for (var cur = el, depth = 0; cur && cur.nodeType === 1 && cur !== document.body && depth < 6; depth++, cur = cur.parentElement) {
      var p = cur.tagName.toLowerCase();
      var cls = Array.prototype.filter.call(cur.classList, function (c) { return !/^(is-|js-|active|open|show|slick|swiper|splide)/.test(c); }).slice(0, 2);
      if (cls.length) p += "." + cls.map(function (c) { return CSS.escape(c); }).join(".");
      var par = cur.parentElement;
      if (par && Array.prototype.filter.call(par.children, function (s2) { return s2.matches(p); }).length > 1) p += ":nth-child(" + (Array.prototype.indexOf.call(par.children, cur) + 1) + ")";
      parts.unshift(p);
      var joined = parts.join(" > ");
      try {
        if (document.querySelectorAll(joined).length === 1) return joined;
      } catch (e) { /* keep climbing */ }
    }
    return parts.join(" > ");
  }
  // The names the LP folder and the Theme Sets use for these parts, so a scanned block is recognised at a glance.
  var KNOWN = [
    ["[data-el-id='ff2fdff3-a088-41a3-b3e4-21dd3d28f032'], .opening-with-search", "Homepage Opening with Search"],
    ["[data-el-id='bc2e983c-8c71-4c9e-9b1a-970e380ee8de'], .opening-search", "Opening with Search"],
    [".opening-description", "Homepage Opening > Heading"],
    [".opening-search__description", "Opening with Search > Heading"],
    [".gallery-style-menu-grid__item, .gallery-card", "Gallery Style Menu > Card"],
    [".gallery-style-menu, .gallery-component", "Gallery Style Menu"],
    [".boxed-text__description", "Boxed Text > Profile"],
    [".boxed-text", "Boxed Text"],
    [".full-bleed-cta__description", "Full Bleed CTA > Profile"],
    [".full-bleed-cta", "Full Bleed CTA"],
    ["header", "Header"],
    ["footer", "Footer"],
  ];
  function knownName(el) {
    for (var k = 0; k < KNOWN.length; k++) {
      try { if (el.matches(KNOWN[k][0])) return KNOWN[k][1]; } catch (e) { /* skip */ }
    }
    return "";
  }
  var cands = [];
  Array.prototype.forEach.call(document.body.querySelectorAll("*"), function (el) {
    if (SKIP.test(el.tagName) || el.closest("svg") || el.hasAttribute("data-toolbox")) return;
    var cls = typeof el.className === "string" ? el.className : "";
    var lp = knownName(el);
    var elId = el.getAttribute("data-el-id") || "";
    var sec = !elId && el.matches('section[id^="section-"], #global-navbar, #global-footer, #global-sidemenu');
    var named = HINT.test((el.id || "") + " " + cls);
    if (!elId && !sec && !lp && !TAGS.test(el.tagName) && !named) return;
    var r = el.getBoundingClientRect();
    if (r.width < (lp || elId || sec ? 40 : 100) || r.height < (lp || elId || sec ? 20 : 40)) return;
    if (!elId && !sec && !lp && named && !TAGS.test(el.tagName) && r.height < 80) return;
    var st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") return;
    cands.push({ el: el, r: r, lp: lp, elId: elId, sec: sec });
  });
  var set = cands.map(function (c) { return c.el; });
  var out = [];
  cands.forEach(function (c) {
    var depth = 0;
    for (var p = c.el.parentElement; p; p = p.parentElement) if (set.indexOf(p) !== -1) depth++;
    if (depth > 3 || out.length >= 120) return;
    var h = c.el.querySelector("h1, h2, h3, h4");
    var text = ((h || c.el).textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
    var cls = typeof c.el.className === "string" ? c.el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2) : [];
    var label = c.lp || "Other: " + c.el.tagName.toLowerCase() + (c.el.id && !/\d{4,}/.test(c.el.id) ? "#" + c.el.id : cls.length ? "." + cls.join(".") : "");
    out.push({ lp: !!c.lp, elId: c.elId, name: c.elId || c.sec ? c.lp || (c.el.id === "global-navbar" ? "Header / navbar" : c.el.id === "global-footer" ? "Footer" : c.el.id === "global-sidemenu" ? "Side menu" : "") : label, text: text, selector: selectorOf(c.el), depth: depth, size: Math.round(c.r.width) + " x " + Math.round(c.r.height), top: Math.round(c.r.top + window.scrollY) });
  });
  // the same part more than once (three gallery cards): number them
  var count = {}, index = {};
  out.forEach(function (o) { count[o.name] = (count[o.name] || 0) + 1; });
  out.forEach(function (o) {
    if (o.name && count[o.name] > 1) { index[o.name] = (index[o.name] || 0) + 1; o.name += " " + index[o.name]; }
  });
  return out;
}
