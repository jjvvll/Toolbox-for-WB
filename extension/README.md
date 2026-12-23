# Toolbox Companion

A side-panel extension for the Toolbox: the client you're working on, with their note, checklist, timer and colours, beside any tab, plus a live CSS editor fed from the Theme Sets designs.

## Install (once)
1. Chrome → `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → choose this `extension` folder.
2. Open the extension's **Options** and set where the Toolbox runs: both `http://localhost:3000` and your deployed link are filled in by default; separate more with spaces. Save. If both are open, the panel follows the tab you used last (each keeps its own local copy).
3. Keep the Toolbox open in a tab (and sign in to it once in this browser, for the database fallback). Click the extension icon, or press `Alt+Shift+T`, to open the panel.

The panel is a live shadow of your open Toolbox tab: it asks that tab (through a small relay script the extension adds to it) for the open client, their note, checklist, timer and colours, so there is no delay and it includes work that hasn't reached the database yet. Switching client in the panel goes through the tab too, exactly like the app's own switcher.

With no Toolbox tab open, it falls back to reading the database through the Toolbox's server (`/api/companion`, signed in with your Toolbox login; the extension never holds the database key). The panel says which one you're seeing.

## Which client is open
One value, saved in the database (the `client_state` record `_app:active`), is the client you're working on, for every tool, every computer and the extension. Start / the client switcher in the app, or **Switch** in the panel, change it; the old client's timer is paused. The app picks up a change when it loads, when you come back to its tab, and every two minutes.

## The panel
- **Top:** the client, their timer, and their colours (click one to copy; "Use these colours on this page" adds the client's `:root` variables to the site).
- **Notes tab:** the open client's checklist (every highlight in the note, with done / not done; ticking stays in the note window), then each section of the note and its links, with Copy text.
- **Float the colours on every tab** (at the top): a small box with the client's colours on every website. Click a colour to copy its hex. Drag it by its top bar, or click ⠿ for the next corner; it sits in the same place in every tab. – makes it small, ✕ turns it off everywhere. Chrome doesn't allow it on its own pages (new tab, settings, the Web Store).
- **BD tab:** the open client's briefing document from the Tracker (name, email, phones, address, links). Click a row to copy it; a phone is copied with its label (`Mobile: (512) 555-0100`). With no client open, it's the BD of the task being timed. Fill it in or change it in the Tracker.
- **Pages tab:** the open client's SEO and site verbiage, imported as CSV files in the Tracker (**Page copy** on the client's row). Click a row to copy it. **Copy prompt** gives the prompt that makes the CSV, with the client's name and bio filled in; paste the internal tool's result after it.
- **CSS tab:** pick a template. Gallery styles, tiers, moods, effects and logo hover are one-at-a-time (picking one replaces the last); Logo add-ons are tick boxes that stack on top. Your own CSS applies as you type. **Re-apply on reload** brings it back when the site reloads.
- **Heading** fills the opening that is already on the page (`.opening-description`, or `.opening-search__description` on Visionary). **Profile** goes into a boxed text (Producer, Masterpiece) or full bleed CTA (Visionary) description: the extension adds its own empty section right after the opening and never overwrites a real one. Fill the Selector box (or Pick) to put any design in any element instead.

- **Colors:** under the designs, one color picker for each root variable the chosen design uses (starting from the client's color). Changing one rewrites that var() in the CSS, live on the page and in what you copy. **Copy HTML / Copy CSS** give the chosen heading or profile (CSS includes the site fixes and the Section Library button design) as customized.

- **Code:** once a design is chosen, its CSS (and HTML for heading and profile) is in editable boxes that apply live; Reset to default restores it. Choosing another design drops your edits.
- **Ask an AI:** copies a prompt with the client's notes, palette and every design (id, set, name, one-line description). Paste it into any AI chat, paste the answer back, and press Use on a pick to select it for gallery, heading and profile.
- **AI picks colors too:** the prompt lists the palette, which root variable has which color now, and the variables each design uses. The AI answers with the design and, if it wants, `colors: --variable=#HEX@60` (palette colors only, opacity optional). Anything outside the palette, or a variable the design doesn't use, is ignored.
- **Use** on a pick selects the design and puts it on the page as the gallery style, the heading and the profile, with its colors.
- **Everything for an AI:** "Copy everything" gives the chosen gallery CSS, heading HTML + CSS and profile HTML + CSS in one text with `=== NAME ===` marker lines. Paste the AI's whole answer back and "Apply it" sends each piece to its place (code fences are removed; sections left out stay as they were).
- **Styles 05-10** (Editorial Luxury to Corporate Commercial) now have a heading and a profile in all three templates (`scripts/make-partners.mjs`, then `scripts/import-lp.mjs`).
- **Too long to paste?** Both the AI-pick prompt and "Copy everything" have **Download as file** (a .txt to attach to the chat). Save the AI's answer as a file too and use **Load answer from file** to apply it.
- **Palette variables the page lacks:** designs use `var(--typography-light)`, `var(--primary-dark)` etc. When a site doesn't define one, the extension defines it from the client's palette (never touching the ones the site has), so the CSS shows. It needs the client's palette: open a client first.
- **Heading on a homepage opening with search:** the opening's own title and search form are hidden (Remove brings them back), and the heading goes inside `.opening-description`.

## Pick tab: HTML + CSS of any element, for an AI
- **Pick an element** (up/down arrows move to the parent or child), and its cleaned HTML plus every CSS rule on the page that styles it (media queries, hover/::before rules, used keyframes and fonts, the `var(--x)` variables with their values, and how it looks now) is copied automatically. Other sites' stylesheets the page hides from scripts are fetched by the extension.
- **Copy HTML + CSS / HTML / CSS**, or **Download file** when it is too long to paste.
- **Add to homepage kit** puts it in the kit.

## Rules tab: text of any website, into the note
- **Pick an element** on any site (made for state, MLS and brokerage rules pages). Its text appears in the panel with its headings, lists (lettered ones too), bold and links. Click in it to edit it.
- **Take more / Take less** moves to the part of the page around it and back. When the page keeps text folded away (closed accordions), a tick box adds it.
- **Add to note** puts it at the end of State, MLS or Brokerage compliance, or a section of the note page, of the client named at the top, and saves the page's link. This needs the Toolbox open in a tab.
- **Notion pages:** all of a long page is read (it scrolls through by itself, then goes back to where you were), numbered and lettered lists are kept, and properties, discussions and buttons are left out. Open closed toggles first.
- PDFs and text in pictures can't be picked: paste a screenshot of them into the note instead.

## Homepage kit (CSS tab)
Add each part of the homepage you theme (opening, gallery, profile, footer…). **Copy all** or **Download file** gives one text: instructions for the AI (write one matching theme, no border-radius on containers), the client's colours, then every element's HTML and CSS. Kept per site; **Re-read all** refreshes it from the page. After updating the extension, reload it at `chrome://extensions` (it asks for the new clipboard permission).
