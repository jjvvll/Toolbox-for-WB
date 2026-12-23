-- Tables for the Toolbox app: notes (with their folders and templates) and the error log.
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what's missing.
--
-- Only the app's server talks to these tables, with the secret (service role) key, behind
-- the app's own login. Row Level Security is on with no policies, so the public
-- (publishable/anon) key can't read or change anything.

-- Notes, folders and templates are stored as the app keeps them (`data`), with a few
-- columns copied out so they're easy to browse in the Table Editor.
create table if not exists public.notes (
  id text primary key,
  title text not null default '',
  data jsonb not null,
  updated_at bigint not null,            -- the app's edit time (ms since 1970)
  deleted boolean not null default false, -- deleted in the app; kept so other browsers learn about it
  synced_at timestamptz not null default now()
);

create table if not exists public.folders (
  id text primary key,
  name text not null default '',
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now()
);

create table if not exists public.templates (
  id text primary key,
  name text not null default '',
  data jsonb not null,
  updated_at bigint not null,
  deleted boolean not null default false,
  synced_at timestamptz not null default now()
);

-- The error log: one row per distinct error (repeats are counted, like in the app).
create table if not exists public.error_log (
  key text primary key,                 -- tool + kind + message
  tool text not null,
  kind text not null,
  message text not null,
  detail text not null default '',
  count integer not null default 1,
  first_at timestamptz not null,
  last_at timestamptz not null,
  synced_at timestamptz not null default now()
);

create index if not exists notes_updated_at_idx on public.notes (updated_at desc);
create index if not exists error_log_last_at_idx on public.error_log (last_at desc);

alter table public.notes enable row level security;
alter table public.folders enable row level security;
alter table public.templates enable row level security;
alter table public.error_log enable row level security;

-- Added 2026-11-20: the note's compliance page (State, MLS and Brokerage compliance, each a
-- link and the pasted guidelines). The app keeps it inside `data` like the rest of the note;
-- this column is a copy, so it's easy to browse in the Table Editor.
-- Shape: {"state": {"link": "...", "notes": "<p>…</p>"}, "mls": {…}, "brokerage": {…}}
alter table public.notes add column if not exists compliance jsonb;

-- Fill it in for notes saved before the column existed.
update public.notes
set compliance = case
  when jsonb_typeof(data->'compliance') = 'object' then data->'compliance'
  -- The first version was one text area; the app shows that text under State compliance.
  when jsonb_typeof(data->'compliance') = 'string' and data->>'compliance' <> ''
    then jsonb_build_object('state', jsonb_build_object('link', '', 'notes', data->>'compliance'))
end
where compliance is null and data ? 'compliance';

-- Added 2026-11-20: compliance entries. Each part (State, MLS, Brokerage) lists its states,
-- MLSs or brokerages: usually one, sometimes two or more, each with a name and its own link.
-- They're stored in the part, in `data` and in the `compliance` column alike, so no column
-- changes are needed:
-- Shape: {"state": {"entries": [{"title": "California", "link": "https://…"}, …], "notes": "<p>…</p>"}, "mls": {…}, "brokerage": {…}}
-- Parts saved earlier have one "link" for the whole part (and briefly "titles"); the app
-- converts them when the note is opened, and the view below reads them the same way.
-- This replaces the short-lived note_compliance_titles view. Safe to run again.
drop view if exists public.note_compliance_titles;

comment on column public.notes.compliance is
  'Copy of the note''s compliance page: {"state"|"mls"|"brokerage": {"entries": [{"title": text, "link": text}], "notes": html}}. Older parts have "link" (and maybe "titles") instead of "entries".';

-- Every state / MLS / brokerage as its own row (in order), with its link, for browsing and
-- searching in the Table Editor. Deleted notes and empty rows are left out.
-- security_invoker: the view follows the notes table's Row Level Security instead of
-- bypassing it, so the public key still can't read anything.
create or replace view public.note_compliance_entries
with (security_invoker = true) as
with parts as (
  select
    n.id as note_id,
    n.title as note_title,
    part.key as part,
    case
      when jsonb_typeof(part.value->'entries') = 'array' then part.value->'entries'
      -- Older shape: each title becomes an entry, the first one taking the part's link
      -- (no titles: falls through to the one-link case below via coalesce).
      when jsonb_typeof(part.value->'titles') = 'array' then coalesce(
        (
          select jsonb_agg(
            jsonb_build_object('title', t.title, 'link', case when t.i = 1 then coalesce(part.value->>'link', '') else '' end)
            order by t.i
          )
          from jsonb_array_elements_text(part.value->'titles') with ordinality as t(title, i)
        ),
        case
          when coalesce(btrim(part.value->>'link'), '') <> ''
            then jsonb_build_array(jsonb_build_object('title', '', 'link', part.value->>'link'))
          else '[]'::jsonb
        end
      )
      -- Oldest shape: one link and no name.
      when coalesce(btrim(part.value->>'link'), '') <> '' then
        jsonb_build_array(jsonb_build_object('title', '', 'link', part.value->>'link'))
      else '[]'::jsonb
    end as entries
  from public.notes n
  cross join lateral jsonb_each(
    case when jsonb_typeof(n.compliance) = 'object' then n.compliance else '{}'::jsonb end
  ) as part(key, value)
  where not n.deleted
    and jsonb_typeof(part.value) = 'object'
)
select
  p.note_id,
  p.note_title,
  p.part,                                          -- state, mls or brokerage
  e.position::int as position,                     -- 1 for the first one
  btrim(coalesce(e.entry->>'title', '')) as title, -- the state, MLS or brokerage name
  btrim(coalesce(e.entry->>'link', '')) as link
from parts p
cross join lateral jsonb_array_elements(p.entries) with ordinality as e(entry, position)
where btrim(coalesce(e.entry->>'title', '')) <> ''
   or btrim(coalesce(e.entry->>'link', '')) <> '';

-- Rollback (only if needed): run these lines to go back to the titles-only version.
--
-- drop view if exists public.note_compliance_entries;
-- comment on column public.notes.compliance is
--   'Copy of the note''s compliance page: {"state"|"mls"|"brokerage": {"titles": [text], "link": text, "notes": html}}. Parts saved before titles existed have no "titles".';
-- create or replace view public.note_compliance_titles
-- with (security_invoker = true) as
-- select
--   n.id as note_id,
--   n.title as note_title,
--   part.key as part,
--   t.position::int as position,
--   btrim(t.title) as title
-- from public.notes n
-- cross join lateral jsonb_each(
--   case when jsonb_typeof(n.compliance) = 'object' then n.compliance else '{}'::jsonb end
-- ) as part(key, value)
-- cross join lateral jsonb_array_elements_text(
--   case when jsonb_typeof(part.value->'titles') = 'array' then part.value->'titles' else '[]'::jsonb end
-- ) with ordinality as t(title, position)
-- where not n.deleted
--   and btrim(t.title) <> '';

-- Added 2026-11-30: saved links (the Links tool). Stored like notes: the whole link in
-- `data`, with its name, address and group copied out for browsing in the Table Editor.
-- Safe to run again.
create table if not exists public.links (
  id text primary key,
  title text not null default '',
  url text not null default '',
  category text not null default '',      -- the link's group; empty for none
  data jsonb not null,
  updated_at bigint not null,             -- the app's edit time (ms since 1970)
  deleted boolean not null default false, -- deleted in the app; kept so other browsers learn about it
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.links enable row level security;

create index if not exists links_category_idx on public.links (category);

-- Added 2026-12-07: each client's color palette and timer (a client is a note), so they
-- follow you to other computers. One row per client and kind, so a palette changed on one
-- computer and a timer started on another don't overwrite each other. The whole value is in
-- `data` (data->'value'); `client` and `kind` are copied out for browsing in the Table Editor.
-- Which client is open is kept per computer, not here. Safe to run again.
create table if not exists public.client_state (
  id text primary key,                    -- <note id>:palette or <note id>:timer (_general: no client open); <tracker id>:seo or :verbiage (page copy); _auth:… (the login: ended logins and wrong password counts, kept on the server)
  client text not null default '',        -- the note's id; empty for no client
  kind text not null default '',          -- palette, timer, seo, verbiage, active or guides (the guideline links: _app:guides)
  data jsonb not null,
  updated_at bigint not null,             -- the app's edit time (ms since 1970)
  deleted boolean not null default false, -- deleted in the app (its note was deleted); kept so other browsers learn about it
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.client_state enable row level security;

create index if not exists client_state_client_idx on public.client_state (client);

-- Added 2026-12-18: captured LP elements (the Capture tool): each element's HTML and the CSS
-- that styles it, kept apart. One row per distinct html + css (id = SHA-256 of both), so an
-- element repeated on every page of a site, or the same on many sites, is stored once with
-- every place it was seen in `sources`. Safe to run again.
create table if not exists public.captures (
  id text primary key,
  el_id text not null default '',         -- the element's data-el-id
  name text not null default '',          -- the LP element name, e.g. "Gallery Menu"
  template text not null default '',      -- the LP template it belongs to
  heading text not null default '',       -- a short piece of its text, to tell apart same-named elements
  html text not null default '',
  css text not null default '',
  sources jsonb not null default '[]'::jsonb, -- [{ "site": "https://…", "pages": ["/", "/about"] }]
  captured_at bigint not null,            -- ms since 1970 of the latest capture
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.captures enable row level security;

create index if not exists captures_name_idx on public.captures (name);
create index if not exists captures_el_id_idx on public.captures (el_id);

-- Added 2026-12-18 (later): the scripts each captured element needs to work in its preview,
-- like SingleFile's "keep scripts" mode. The code is stored once per script (id = SHA-256 of it)
-- and each capture lists its scripts in page order: "h:<id>" (code in capture_scripts) or
-- "m:<url>" (a module, loaded from its address). Safe to run again.
create table if not exists public.capture_scripts (
  id text primary key,
  code text not null,
  created_at timestamptz not null default now()
);

alter table public.capture_scripts enable row level security;

alter table public.captures add column if not exists scripts jsonb not null default '[]'::jsonb;

-- Added 2026-12-19: the page around each captured element (the <html> and <body> attributes and the
-- wrapper tags it sits in), so the preview can rebuild it. Safe to run again.
alter table public.captures add column if not exists shell jsonb not null default '{}'::jsonb;

-- Added 2026-12-23: the Tracker tool's jobs (websites and revision rounds). Stored like notes: the
-- whole entry in `data`, with the columns worth browsing copied out. TRACKER_SQL in
-- app/api/sync/route.ts is this same query, shown in the app when the table is missing.
-- Safe to run again.
create table if not exists public.tracker (
  id text primary key,
  kind text not null default '',          -- wd (website from scratch) or rr (revision round)
  name text not null default '',
  type text not null default '',          -- the plan (wd) or revision type (rr)
  status text not null default '',        -- rfqa, sfa, done or paused; empty for none yet
  work_date text not null default '',     -- the work day in the Philippines, YYYY-MM-DD
  data jsonb not null,
  updated_at bigint not null,             -- the app's edit time (ms since 1970)
  deleted boolean not null default false, -- deleted in the app; kept so other browsers learn about it
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.tracker enable row level security;

create index if not exists tracker_work_date_idx on public.tracker (work_date);
