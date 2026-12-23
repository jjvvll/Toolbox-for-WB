// The client's colours floating on the page, to copy from while working. Runs in every tab while it's on
// (background.js puts it there). It only reads what's stored: `float` is whether it's on and where it sits,
// the same in every tab, and `floatColors` is what to show. The shadow root is closed, so the website can't
// restyle it or read the client's name from it.
(function () {
  if (window.__tbFloat || document.contentType !== "text/html" || !document.documentElement) return;
  window.__tbFloat = true;
  // Left by the extension's version from before it was reloaded.
  document.querySelectorAll("[data-toolbox-float]").forEach((e) => e.remove());

  const MARGIN = 8;
  const CSS = `
    :host { color-scheme: dark }
    * { box-sizing: border-box }
    .box { width: 204px; font: 12px/1.35 "Google Sans Flex", system-ui, sans-serif; color: #efede4; background: #1f1f1e; border: 1px solid #625e4a; border-radius: 20px; box-shadow: 0 8px 28px #0009; overflow: hidden }
    .head { display: flex; align-items: center; gap: 2px; padding: 5px 6px 5px 5px; background: #3b392e; cursor: grab; touch-action: none; -webkit-user-select: none; user-select: none }
    .head.dragging, .head.dragging * { cursor: grabbing }
    .small .body { display: none }
    .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600 }
    button { font: inherit; color: inherit; margin: 0; padding: 0; border: 0; background: none; cursor: pointer; border-radius: 13px }
    button:focus-visible { outline: 2px solid #e8d88c; outline-offset: -2px }
    .head button { flex: none; width: 26px; height: 26px; border-radius: 50%; color: #c4c1b5 } .head button:hover { background: #4b4833; color: #efede4 }
    .head .grip { cursor: inherit; font-size: 14px }
    .body { max-height: min(60vh, 420px); overflow-y: auto; overscroll-behavior: contain; padding: 8px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; scrollbar-width: thin; scrollbar-color: #68665d transparent }
    .c { padding: 3px; text-align: center } .c:hover { background: #474741 }
    .c i { display: block; height: 32px; border-radius: 11px; border: 1px solid #ffffff59 }
    .c span { display: block; margin-top: 2px; font: 10.5px/1.3 ui-monospace, Consolas, monospace }
    .c.done span { color: #e8d88c; font-weight: 700 }
    .none { grid-column: 1 / -1; margin: 2px; color: #c4c1b5 }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%) }
    @media print { .box { display: none } }`;

  let state = null; // { on, x, y, small }: x and y go from 0 (left, top) to 1 (right, bottom), so it fits any window size
  let data = null; // { client, colors: [{ hex, names }] }
  let shown = "";
  let ui = null;
  let dragging = false;

  const make = (tag, className, text) => {
    const e = document.createElement(tag);
    e.className = className || "";
    if (text) e.textContent = text;
    return e;
  };
  /** Saved for every tab. False when the extension was reloaded: this copy can't do anything any more. */
  function save(changes) {
    state = { ...state, ...changes };
    if (!chrome.runtime || !chrome.runtime.id) return void (ui && ui.host.remove());
    chrome.storage.local.set({ float: state });
  }

  function build() {
    const host = document.createElement("div");
    host.setAttribute("data-toolbox-float", "");
    host.setAttribute("data-toolbox", "1");
    host.style.cssText = "all:initial!important;display:block!important;position:fixed!important;margin:0!important;z-index:2147483647!important";
    const root = host.attachShadow({ mode: "closed" });
    // Not a <style>: a site's security policy could block that.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];

    const box = make("div", "box");
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Client colours");
    const head = make("div", "head");
    const grip = make("button", "grip", "⠿");
    grip.title = "Drag to move. Click for the next corner, or use the arrow keys.";
    grip.setAttribute("aria-label", "Move the colours: click for the next corner, or use the arrow keys");
    const name = make("div", "name");
    const small = make("button");
    small.onclick = () => (save({ small: !state.small }), render());
    const close = make("button", "", "✕");
    close.title = "Stop floating (turn it on again in the Toolbox panel)";
    close.setAttribute("aria-label", "Close the floating colours in every tab");
    close.onclick = () => (save({ on: false }), render());
    head.append(grip, name, small, close);
    const body = make("div", "body");
    const live = make("div", "sr");
    live.setAttribute("aria-live", "polite");
    box.append(head, body, live);
    root.append(box);
    ui = { host, box, head, grip, name, small, body, live };

    // The cursor stays in the page's own field, so a copied colour can be pasted right away.
    box.addEventListener("mousedown", (e) => e.preventDefault());
    // The page never sees these clicks, or it would close its own menus and pop-ups.
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "keydown", "keyup", "touchstart", "touchend", "wheel"]) host.addEventListener(type, (e) => e.stopPropagation(), { passive: true });

    let from = null;
    let moved = false;
    head.addEventListener("pointerdown", (e) => {
      const button = e.target.closest("button");
      if (e.button !== 0 || (button && button !== grip)) return;
      const r = host.getBoundingClientRect();
      from = { x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top };
      moved = false;
      head.setPointerCapture(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (!from || !head.hasPointerCapture(e.pointerId)) return;
      if (!dragging && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4) return; // still a click
      dragging = moved = true;
      head.classList.add("dragging");
      moveTo(e.clientX - from.dx, e.clientY - from.dy);
    });
    head.addEventListener("lostpointercapture", (e) => {
      const wasClick = !moved && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4 && root.elementFromPoint(e.clientX, e.clientY) === grip;
      from = null;
      dragging = false;
      head.classList.remove("dragging");
      if (moved) save(spot());
      else if (wasClick) nextCorner();
    });
    grip.onclick = (e) => e.detail === 0 && nextCorner(); // Enter or Space; the mouse is handled above
    grip.onkeydown = (e) => {
      const [dx, dy] = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -15], ArrowDown: [0, 15] }[e.key] || [];
      if (dx === undefined) return;
      e.preventDefault();
      const r = host.getBoundingClientRect();
      moveTo(r.left + dx, r.top + dy);
      save(spot());
    };
  }

  const room = () => ({ w: Math.max(0, innerWidth - ui.host.offsetWidth - MARGIN * 2), h: Math.max(0, innerHeight - ui.host.offsetHeight - MARGIN * 2) });
  /** Puts it there, but always inside the window. */
  function moveTo(left, top) {
    const { w, h } = room();
    ui.host.style.setProperty("left", MARGIN + Math.max(0, Math.min(left - MARGIN, w)) + "px", "important");
    ui.host.style.setProperty("top", MARGIN + Math.max(0, Math.min(top - MARGIN, h)) + "px", "important");
  }
  function spot() {
    const { w, h } = room();
    const r = ui.host.getBoundingClientRect();
    return { x: w ? (r.left - MARGIN) / w : 0, y: h ? (r.top - MARGIN) / h : 0 };
  }
  function place() {
    const { w, h } = room();
    moveTo(MARGIN + (state.x ?? 1) * w, MARGIN + (state.y ?? 0) * h);
  }
  function nextCorner() {
    const corners = [[0, 0, "top left"], [1, 0, "top right"], [1, 1, "bottom right"], [0, 1, "bottom left"]];
    const { x, y } = spot();
    const now = corners.findIndex((c) => c[0] === Math.round(x) && c[1] === Math.round(y));
    const [nx, ny, label] = corners[(now + 1) % 4];
    save({ x: nx, y: ny });
    place();
    ui.live.textContent = `Colours moved to the ${label}`;
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Not on http pages, or the site doesn't allow it: the older way.
    }
    let ok = false;
    const put = (e) => {
      e.clipboardData.setData("text/plain", text);
      e.preventDefault();
      e.stopImmediatePropagation();
      ok = true;
    };
    window.addEventListener("copy", put, true);
    try {
      document.execCommand("copy");
    } catch {
      ok = false;
    }
    window.removeEventListener("copy", put, true);
    return ok;
  }

  function render() {
    if (!state || !state.on) {
      if (ui) ui.host.remove();
      return;
    }
    if (!ui) build();
    if (!ui.host.isConnected) {
      document.documentElement.append(ui.host);
      try {
        // Above everything on the page, whatever its z-index.
        ui.host.popover = "manual";
        ui.host.showPopover();
      } catch {
        // an older browser: its z-index does the job
      }
    }
    ui.box.classList.toggle("small", !!state.small);
    ui.small.textContent = state.small ? "+" : "–";
    ui.small.title = state.small ? "Show the colours" : "Make it small";
    ui.small.setAttribute("aria-label", ui.small.title);
    ui.small.setAttribute("aria-expanded", String(!state.small));
    const key = JSON.stringify(data);
    if (key !== shown) {
      shown = key;
      const { client = "", colors = [] } = data || {};
      ui.name.textContent = client || "No client";
      ui.name.title = client;
      ui.body.replaceChildren(
        ...colors.map((c) => {
          const b = make("button", "c");
          const label = make("span", "", c.hex);
          const swatch = make("i");
          swatch.style.background = c.hex;
          b.append(swatch, label);
          b.title = [c.hex, (c.names || []).join(", "), "Click to copy"].filter(Boolean).join("\n");
          b.setAttribute("aria-label", `Copy ${c.hex}`);
          let timer;
          b.onclick = async () => {
            const ok = await copy(c.hex);
            label.textContent = ok ? "Copied" : "Blocked";
            ui.live.textContent = ok ? `${c.hex} copied` : "Copying was blocked";
            b.classList.toggle("done", ok);
            clearTimeout(timer);
            timer = setTimeout(() => ((label.textContent = c.hex), b.classList.remove("done")), 1200);
          };
          return b;
        }),
      );
      if (!colors.length) ui.body.append(make("p", "none", client ? "No colours saved for this client yet. Make them in the Color Palette." : "No colours yet. Start a client in the Toolbox."));
    }
    if (!dragging) place();
  }

  const read = async () => {
    const got = await chrome.storage.local.get(["float", "floatColors"]);
    state = got.float || null;
    data = got.floatColors || null;
    render();
  };
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || (!changes.float && !changes.floatColors)) return;
    if (changes.floatColors) data = changes.floatColors.newValue || null;
    if (changes.float && !dragging) state = changes.float.newValue || null;
    render();
  });
  addEventListener("resize", () => ui && ui.host.isConnected && !dragging && place());
  addEventListener("pageshow", (e) => e.persisted && read()); // back to a page the browser had kept asleep
  read();
})();
