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
  if (window.__tbPicking) window.__tbPicking.stop(); // a newer pick takes over
  window.__tbPicking = { stop: stop, key: key };
  var box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #3f8fd8;background:rgba(63,143,216,.16);left:0;top:0;width:0;height:0";
  var tip = document.createElement("div");
  tip.textContent = "Click the element to use. Up/Down arrows: parent/child. Esc cancels.";
  tip.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;left:50%;top:12px;transform:translateX(-50%);background:#1f2226;color:#e9ebee;font:600 13px system-ui;padding:6px 12px;border-radius:6px";
  // A frame keeps the mouse to itself; while picking, the page gets it instead.
  var hush = document.createElement("style");
  hush.textContent = "iframe { pointer-events: none !important }";
  document.documentElement.append(box, tip, hush);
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
    hush.remove();
    window.__tbPicking = null;
  }
  function move(e) {
    var under = document.elementFromPoint(e.clientX, e.clientY);
    if (under && under.hasAttribute("data-toolbox-float")) return; // the floating colours (float.js)
    // Frames let the mouse through (see `hush`), so the one under it is found by its place.
    var frame = under && Array.prototype.find.call(under.querySelectorAll("iframe"), function (f) {
      var r = f.getBoundingClientRect();
      return f.checkVisibility() && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (frame) under = frame;
    // For its text, the whole paragraph rather than the bold word or link under the mouse.
    while (kind === "pick-text" && under && under.parentElement && !/^(IFRAME|IMG|OBJECT|EMBED)$/.test(under.tagName) && getComputedStyle(under).display === "inline") under = under.parentElement;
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
    if (e.target.hasAttribute && e.target.hasAttribute("data-toolbox-float")) return; // copying a colour, not picking
    e.preventDefault();
    e.stopPropagation();
    var el = current || e.target;
    stop();
    window.__tbPicked = el; // for tbReadText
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

/** Keys pressed in the panel while picking: it keeps the keyboard after its button is clicked, not the page. */
function tbPickKey(name) {
  if (window.__tbPicking) window.__tbPicking.key({ key: name, preventDefault: function () {} });
}

/**
 * The text of the element picked last, as simple HTML for a note: headings, paragraphs, lists,
 * bold, italic and links. step 1 takes the element around it first, -1 goes back in.
 * Returns { ok, html, full, hidden, page, bigger, smaller }: `full` also has the text the page
 * keeps folded away (closed accordions), `hidden` is how many words that is.
 * List items drawn without real lists (Notion) come out as <div data-m="a.">, one by one; the
 * panel makes lists of them (joinLists). Notion also only has the rows near the screen in the page: those lists
 * are scrolled through first. `partial`: some rows never loaded. `closed`: toggles left closed.
 */
async function tbReadText(step) {
  var el = window.__tbPicked;
  if (!el || !el.isConnected) return { ok: false, message: "The page changed since. Pick the element again." };
  var inner = (window.__tbInner = step ? window.__tbInner || [] : []);
  var bigger = function (n) { return n.parentElement || (n.getRootNode() && n.getRootNode().host) || null; };
  var words = function (n) { return (n.innerText || "").replace(/\s+/g, " ").trim(); };
  if (step === 1) {
    // Wrappers that add no text of their own would look like nothing happened.
    for (var was = words(el), up = bigger(el); up && up !== document.documentElement; up = bigger(up)) {
      if (el === window.__tbPicked) inner.push(el);
      el = up;
      if (words(el) !== was) break;
    }
  } else if (step === -1 && inner.length) el = inner.pop();
  window.__tbPicked = el;

  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|IFRAME|OBJECT|EMBED|VIDEO|AUDIO|CANVAS|SVG|INPUT|SELECT|TEXTAREA|IMG|PICTURE|LINK|META|HEAD)$/i;
  // Notion's own controls around a page's text.
  var CHROME = ".notion-page-controls, [aria-label='View/hide details'], [data-pinned-row-wrapper], .notion-floating-table-of-contents, .notion-page-view-discussion, .layout-content-with-divider:has(.notion-page-view-discussion), .notion-topbar, .notion-sidebar-container, .notion-help-button";
  var MARKER = /^([\u2022\u25e6\u25aa\u2023\u2013-]|\d{1,3}[.)]|[a-z]{1,4}[.)])$/i;
  var INLINE = /^(A|ABBR|B|BDI|BDO|CITE|CODE|DEL|DFN|EM|FONT|I|INS|KBD|LABEL|MARK|Q|S|SMALL|SPAN|STRONG|SUB|SUP|TIME|U|VAR|BUTTON)$/;
  var withFolded = false;
  var esc = function (s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var tidy = function (s) { return s.replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, "").replace(/[ \t\n]+/g, " "); };
  var hasText = function (html) { return /\S/.test(html.replace(/<[^>]*>/g, "").replace(/\u00a0/g, " ")); };
  var kids = function (n) {
    if (n.shadowRoot) return Array.from(n.shadowRoot.childNodes);
    if (n.tagName === "SLOT" && n.assignedNodes().length) return n.assignedNodes();
    return Array.from(n.childNodes);
  };
  function skipped(n) {
    if (SKIP.test(n.tagName)) return true;
    if (n !== el && n.matches(CHROME)) return true;
    var cs = getComputedStyle(n);
    if (/icon|awesome/i.test(cs.fontFamily)) return true; // icon fonts spell out names like "expand_more"
    var clips = cs.overflowX !== "visible" || cs.overflowY !== "visible" || cs.clip !== "auto";
    var r = n.getBoundingClientRect();
    if (clips && r.width > 0 && r.width <= 1 && r.height <= 1) return true; // only for screen readers
    if (withFolded || cs.display === "contents") return false;
    if (cs.visibility !== "visible" && n.children.length === 0) return true;
    return !n.checkVisibility() || (clips && r.height < 1 && r.width > 1);
  }
  var isInline = function (n) {
    var d = getComputedStyle(n).display;
    return d === "none" || d === "contents" ? INLINE.test(n.tagName) : /^inline/.test(d);
  };
  /** Whether it has blocks of its own inside, so it can't be part of a line. */
  function holdsBlocks(n) {
    return kids(n).some(function (c) { return c.nodeType === 1 && !SKIP.test(c.tagName) && c.tagName !== "BR" && (!isInline(c) || holdsBlocks(c)); });
  }
  /** Everything in it as one line, with its bold, italic and links. */
  function line(n, plain) {
    if (n.nodeType === 3) {
      var pre = n.parentElement && /pre|break-spaces/.test(getComputedStyle(n.parentElement).whiteSpace);
      var words = esc(n.nodeValue.replace(/\u00a0/g, " "));
      return pre ? words.replace(/\r?\n/g, "<br>") : words.replace(/[ \t\r\n]+/g, " ");
    }
    // Emoji and signs like \u00ae can be small pictures.
    if (n.tagName === "IMG") return /^[^\w\s]{1,8}$/.test(n.alt) && isInline(n) ? esc(n.alt) : "";
    if (n.nodeType !== 1 || (n !== el && skipped(n))) return "";
    if (n.tagName === "BR") return "<br>";
    var out = kids(n).map(function (c) {
      var part = line(c, plain);
      return c.nodeType === 1 && c.tagName !== "BR" && !isInline(c) ? " " + part + " " : part;
    }).join("");
    if (!hasText(out)) return out;
    // Marks go around the words, not the spaces beside them.
    var wrap = function (open, close) {
      var m = /^((?:\s|<br>)*)([\s\S]*?)((?:\s|<br>)*)$/.exec(out);
      out = m[1] + open + m[2] + close + m[3];
    };
    var cs = getComputedStyle(n), around = n.parentElement && getComputedStyle(n.parentElement);
    if (!plain && (isInline(n) || INLINE.test(n.tagName))) {
      if (/^(B|STRONG)$/.test(n.tagName) || (around && cs.fontWeight >= 600 && around.fontWeight < 600)) wrap("<strong>", "</strong>");
      if (/^(I|EM)$/.test(n.tagName)) wrap("<em>", "</em>");
    }
    if (n.tagName === "A" && /^(https?|mailto|tel):/i.test(n.href) && !/<a /.test(out)) wrap('<a href="' + esc(n.href) + '">', "</a>");
    return out;
  }
  function item(html) { return "<li>" + (/^<p>/.test(html) ? html : "<p></p>" + html) + "</li>"; }
  function list(n) {
    var items = kids(n).filter(function (c) { return c.nodeType === 1 && !skipped(c); }).map(blocks).filter(hasText);
    if (!items.length) return "";
    if (n.tagName !== "OL") return "<ul>" + items.map(item).join("") + "</ul>";
    var style = getComputedStyle(n.querySelector("li") || n).listStyleType;
    var type = { "lower-alpha": "a", "lower-latin": "a", "upper-alpha": "A", "upper-latin": "A", "lower-roman": "i", "upper-roman": "I" }[style];
    return "<ol" + (n.start > 1 ? ' start="' + n.start + '"' : "") + (type ? ' type="' + type + '"' : "") + ">" + items.map(item).join("") + "</ol>";
  }
  function table(n) {
    return Array.from(n.rows).filter(function (r) { return !skipped(r); }).map(function (r) {
      var cells = Array.from(r.cells).filter(function (c) { return !skipped(c); });
      // A table used for layout, or with lists in it, reads cell by cell.
      if (cells.length < 2 || cells.some(function (c) { return c.querySelector("table, ul, ol, h1, h2, h3, h4, p + p"); })) return cells.map(blocks).join("");
      var text = cells.map(function (c) { return tidy(line(c, true)); }).join(" | ");
      if (!hasText(text.replace(/\|/g, ""))) return "";
      return "<p>" + (cells.every(function (c) { return c.tagName === "TH"; }) ? "<strong>" + text + "</strong>" : text) + "</p>";
    }).join("");
  }
  /** A row of short pieces (a number beside its title, a label beside its value) is one line. */
  function isRow(n) {
    var cs = getComputedStyle(n);
    if (!/flex$/.test(cs.display) || /column/.test(cs.flexDirection)) return false;
    var parts = kids(n).filter(function (c) { return c.nodeType === 1 && !SKIP.test(c.tagName); });
    if (parts.length < 2 || parts.some(function (c) { return holdsBlocks(c) || /^H[1-6]$/.test(c.tagName); })) return false;
    return parts.filter(function (c) { return (c.textContent || "").trim().length > 60; }).length < 2;
  }
  /** "1.", "a." or a bullet, when that's all the element shows and CSS draws it. */
  function markerOf(n) {
    if (n.nodeType !== 1 || (n.textContent || "").trim()) return "";
    var all = [n].concat(Array.from(n.querySelectorAll("*")).slice(0, 4));
    for (var i = 0; i < all.length; i++) {
      var m = /^"(.*)"$/.exec(getComputedStyle(all[i], "::before").content);
      if (m && MARKER.test(m[1].trim())) return m[1].trim();
    }
    return "";
  }
  function blocks(n) {
    var out = "", run = "";
    if (lists.has(n)) {
      var rows = lists.get(n);
      return Array.from(rows.keys()).sort(function (a, b) { return a - b; }).map(function (i) { return rows.get(i)[withFolded ? "full" : "html"]; }).join("");
    }
    var own = kids(n).filter(function (c) { return c.nodeType === 1; });
    var mark = own.length > 1 && /flex|grid/.test(getComputedStyle(n).display) ? markerOf(own[0]) : "";
    if (mark) {
      var body = own.slice(1).map(block).join("");
      return hasText(body) ? '<div data-m="' + esc(mark) + '">' + (/^<p>/.test(body) ? body : "<p></p>" + body) + "</div>" : "";
    }
    var close = function () {
      var text = tidy(run);
      if (hasText(text)) out += "<p>" + text + "</p>";
      run = "";
    };
    if (isRow(n)) {
      run = kids(n).map(function (c) { return line(c); }).join(" ");
      close();
      return out;
    }
    kids(n).forEach(function (c) {
      if (c.nodeType === 3) return void (run += line(c));
      if (c.tagName === "IMG") return void (run += line(c));
      if (c.nodeType !== 1 || skipped(c)) return;
      if (c.tagName === "BR" || (isInline(c) && !holdsBlocks(c))) return void (run += line(c));
      close();
      out += block(c);
    });
    close();
    return out;
  }
  function block(n) {
    var h = /^H([1-6])$/.exec(n.tagName);
    if (h) {
      var level = Math.min(3, +h[1]), title = tidy(line(n, true).replace(/<br>/g, " "));
      return hasText(title) ? "<h" + level + ">" + title + "</h" + level + ">" : "";
    }
    if (n.tagName === "UL" || n.tagName === "OL") return list(n);
    if (n.tagName === "TABLE") return table(n);
    if (n.tagName === "LI") return "<ul>" + item(blocks(n)) + "</ul>";
    var html = isInline(n) && !holdsBlocks(n) ? "<p>" + tidy(line(n)) + "</p>" : blocks(n);
    if (!hasText(html)) return "";
    return n.tagName === "BLOCKQUOTE" ? "<blockquote>" + html + "</blockquote>" : html;
  }
  var count = function (html) { return (html.replace(/<[^>]*>/g, " ").match(/\S+/g) || []).length; };

  // Notion's lists of rows, read while scrolling through them: list -> row number -> its text.
  var lists = new Map(), partial = false;
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var ROW = "[data-virtual-item-slot]";
  async function loadRows(outer) {
    var rows = new Map(), inner = outer.firstElementChild;
    var read = function () {
      Array.from(inner.children).forEach(function (slot) {
        var at = slot.matches(ROW) && slot.querySelector("[data-index]");
        if (!at) return;
        withFolded = false;
        var html = blocks(slot);
        withFolded = true;
        rows.set(+at.dataset.index, { html: html, full: blocks(slot) });
        withFolded = false;
      });
    };
    var missing = function () { return outer.offsetHeight - inner.offsetHeight > 8; };
    read();
    var scroller = outer.parentElement;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement;
    if (missing() && scroller) {
      var start = scroller.scrollTop, behavior = scroller.style.scrollBehavior;
      var view = function () { return scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect(); };
      // Whether the rows that belong on the screen are there.
      var ready = function () {
        var v = view(), o = outer.getBoundingClientRect(), i = inner.getBoundingClientRect();
        return i.top <= Math.max(v.top, o.top) + 2 && i.bottom >= Math.min(v.bottom, o.bottom) - 2;
      };
      scroller.style.scrollBehavior = "auto";
      try {
        scroller.scrollTop += outer.getBoundingClientRect().top - view().top;
        for (var n = 0; n < 400; n++) {
          for (var wait = 0; wait < 40 && !ready(); wait++) await sleep(50);
          if (!ready()) partial = true;
          await sleep(60);
          read();
          var before = scroller.scrollTop;
          if (outer.getBoundingClientRect().bottom <= view().bottom + 2) break;
          scroller.scrollTop += Math.max(80, scroller.clientHeight * 0.7);
          if (scroller.scrollTop === before) break;
        }
      } finally {
        scroller.scrollTop = start;
        scroller.style.scrollBehavior = behavior;
      }
    } else if (missing()) partial = true;
    var last = Math.max.apply(null, Array.from(rows.keys()));
    if (rows.size !== last + 1) partial = true;
    lists.set(outer, rows);
  }
  var outers = new Set(Array.from(el.querySelectorAll(ROW)).map(function (slot) { return slot.parentElement.parentElement; }));
  for (var outer of outers) {
    // A list inside another list's row is read with that row; one the pick is only a part of, as it is.
    if (el.contains(outer) && !(outer.parentElement.closest(ROW) && el.contains(outer.parentElement.closest(ROW)))) await loadRows(outer);
  }

  var html = block(el);
  withFolded = true;
  var full = block(el);
  if (full.length > 400000) return { ok: false, message: "That's a very long part of the page. Pick a smaller one." };
  var frame = el.tagName === "IFRAME" ? el : el.querySelector("iframe[src]");
  return {
    ok: true,
    html: html,
    full: full,
    hidden: Math.max(0, count(full) - count(html)),
    page: location.href.replace(/#.*$/, ""),
    bigger: el !== document.body,
    smaller: inner.length > 0,
    partial: partial,
    closed: el.querySelectorAll(".notion-toggle-block [aria-expanded=false]").length,
    pdf: document.contentType === "application/pdf",
    frame: !hasText(full) && frame && /^https?:/.test(frame.src) ? frame.src : "",
  };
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

/** Stores the open client's colours for the floating palette (float.js), if they changed. For the panel and background.js, not the page. */
async function tbSaveFloatColors(state) {
  const next = { client: (state.note && state.note.title) || "", colors: (state.colors || []).map((c) => ({ hex: c.hex, names: c.names || [] })) };
  const { floatColors } = await chrome.storage.local.get("floatColors");
  if (JSON.stringify(floatColors) !== JSON.stringify(next)) await chrome.storage.local.set({ floatColors: next });
}
