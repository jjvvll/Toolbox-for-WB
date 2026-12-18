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
function tbPick() {
  if (window.__tbPicking) return;
  window.__tbPicking = true;
  var box = document.createElement("div");
  box.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;border:2px solid #e11d48;background:rgba(225,29,72,.14);left:0;top:0;width:0;height:0";
  var tip = document.createElement("div");
  tip.textContent = "Click the element to use. Esc cancels.";
  tip.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;left:50%;top:12px;transform:translateX(-50%);background:#111;color:#fff;font:600 13px system-ui;padding:6px 12px;border-radius:6px";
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
    current = document.elementFromPoint(e.clientX, e.clientY);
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
    chrome.runtime.sendMessage({ type: "picked", selector: selectorOf(el) });
  }
  function key(e) {
    if (e.key === "Escape") {
      stop();
      chrome.runtime.sendMessage({ type: "picked", selector: "" });
    }
  }
  document.addEventListener("mousemove", move, true);
  document.addEventListener("click", click, true);
  document.addEventListener("keydown", key, true);
}
