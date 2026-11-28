# The Settings redesign of November 2026

What a pane-by-pane audit of the Settings dialog found once every row had
been inventoried, the rules that came out of it, the widgets built for
them, and what was weighed and left. It follows
[settings-layout.md](settings-layout.md), which regrouped the panes; this
change went inside them. The dialog as built:
[dev/settings.md](../dev/settings.md) "The Settings dialog" and "Settings
primitives", the widgets in [dev/ui-design.md](../dev/ui-design.md).

## What was looked at

Every pane's source, its docs paragraph and the browser steps that pin
it, read by area (account and library, appearance and toolbars, reading
and handwriting, the AI panes, backups, administration, the shell and the
kit), each row inventoried with the preference or endpoint behind it and
the conditions it shows under. Then every pane was captured on a seeded
server (an admin, five workspaces, a connection, a backup task, forty
snapshots over two months, a log with warnings and an error, a member
without a connection) at 1440 px in a light and a dark theme and at
390 px, before and after, and two design reviews read the captures pane by
pane. The before-and-after pairs are not kept; the steps that check the
panes are in `frontend/tests/e2e/scenarios/settings.mjs`.

## What read badly

- **Lists that grow without bound.** A workspace's snapshots, one tall row
  with three buttons each, every workspace's history stacked under the
  last; the server's own snapshots the same way; up to 50 workspaces, 500
  glossary terms, 50 styles, 50 skills, every account and guest, every
  paper in Maintenance, 93 shortcuts in one flat list, a connection's last
  100 changes: none bounded, none searchable past a text filter here and
  there, no selector for a workspace among many.
- **Spatial settings described in words.** The two bars were a list of
  rows, each with two segmented controls (up to five pills), about thirty
  pills for seven buttons, with "Top bar" offered as a choice inside the
  section titled Top bar and nothing saying it only applied while pages
  are side by side, or where a hidden button goes.
- **Summaries that led nowhere.** The Server's "1 · 0 warnings · errors"
  tile counted what the log at the bottom of a thirteen-section pane
  listed; Maintenance's tiles, Usage's tiles and the notices pointing at
  Server or Users opened their pane at the top.
- **Controls said twice.** Chat's default reasoning effort and Fast set
  the very preferences the composer's model chip sets, with the levels
  the picked model actually takes; Handwriting's eraser rows repeated the
  strip's eraser options; Language & translation's Translation button
  repeated Toolbars › Viewer tools; Models' Chat models row repeated the
  stars in every model menu; Search opens as set a default the search
  panel reset on every open, and its home-page choice had no effect; a
  shared AI connection was editable in Server and shown again in Models;
  storage showed four times from three sources that disagreed (`/api/quota`
  answers for the open workspace's billing).
- **Chrome as noise.** An "account" tag with a sync glyph on nearly every
  section rule, the same at rest everywhere; sections titled like their
  pane (Chat › Chat, Citations › Citations); one-row sections; hints that
  repeated their label; three looks for an empty state and two for a card.
- **Words.** One object with four names (connection, provider, key,
  service), "Connections" in Models and in Integrations for opposite
  things, git words for a first-time user, PPT citation for what the app
  elsewhere calls Slide citation.

## What changed

Five rules, now in ui-design.md and the settings primitives:

- **A summary leads to its detail.** A tile is a button (`Stat`/`StatText`
  `onClick`, or `pressed` for a filter) and every jump goes through
  `useSettingsNav().go(pane, label, intent)`; the target reads its intent
  with `useJumpIntent` (the Server log opens filtered to errors). The
  warnings and errors behind the log tile are kept in rings of their own
  (`gamma/logbuf.py`), so the jump lands on lines that exist.
- **Lists that can grow are bounded**: `ScrollBox` with a filter and a
  count past eight rows, `SearchSelect` for one of many, `Timeline` for
  anything dated.
- **Show, don't describe**: the bars are edited on a live miniature
  (`BarConfigurator`).
- **Said once**: the duplicates above were removed (their preferences
  stay where the place that sets them keeps them, held by a section's
  tag), and cross-pane pairs moved to one home: shared AI connections to
  Models › Shared with everyone, shared workspaces to Workspaces, the
  Zotero account to Workspaces › Zotero, the search every account shares
  to Server › Online services, Enter makes to Reading › Notes, the read
  window to Chat, storage to Account › Storage alone.
- **Quiet chrome**: sections are grouped cards with the label above; the
  account tag shows only when it has something to say (saving, not saved,
  not synced) and "browser" marks a device's section.

The widgets: the snapshot browser (a workspace selector with counts and
state, a git-style timeline with a dot per snapshot by kind, a detail
panel with every action, local snapshots and store copies merged by
name, the Cloud copies section folded into it and into the destinations'
rows); the bar configurator (a miniature of the top bar in one-pane,
side-by-side and phone previews, a tray for what is hidden, a card for
the selected button, dragging between bar, panes and tray, keyboard moves
and a live region), the same for the viewer strip and the page header;
the shortcut browser (find by pressing keys, changed and clashing views,
folding groups); task rows instead of the backup table; the Server
overview's six tiles and its section index (`PaneIndex`); Usage's metric
tiles as the chart's tabs and one period for everything; a profile page
for Account with one storage view split by workspace; a searchable,
faceted account list with one editor.

## Weighed and left

- **Moving the metadata and slide-citation prompts to Citations.** They
  belong to that task, but the four prompts share one draft and one
  Save; each prompt now says when it applies instead.
- **A Manage page for every synced kind, and Link a Zotero library as a
  three-step flow.** Clones and links keep their sync settings in the
  header pill's gear; one shared row (`SyncLinkRow`) says their state once.
- **An info button for long explanations on touch screens.** Hints were
  cut to a line and the rest kept in `title`; an ⓘ on most rows was more
  noise than the touch case justified.
- **A style browser** merging the style menu, preview, list and the Add
  style dialog; **gesture demos** in Handwriting; **Network proxy as a
  Server section**: each larger than this change.
- **Server-side paging of the admin's account list.** The list pages in
  the browser past a hundred rows; `GET /api/admin/users` still measures
  every account's disk.

## Still open

- A self-service password change (no endpoint lets an account change its
  own password), the name of who resolved a report (the listing has an id
  only), and a marker that tells a DeepSeek device sign-in from a token
  made by hand: each needs the server.
- The account popover's storage ring still reads `/api/quota`; only the
  Settings rail and Account › Storage read the account's own number.
- The shared context menu (`shared/ui/Menus.jsx`) never takes the focus
  and is drawn outside the Settings dialog's Tab cycle, so a ⋯ menu opened
  from a Settings row is not reachable by keyboard. This predates the
  redesign; the text highlighters' actions now also have buttons in their
  editor, the other ⋯ menus do not.
- Restoring a cloud copy as a new workspace still takes a "Before restore"
  snapshot of the empty workspace it made.
- The startup bundle stands close to its ceilings (JS about 1.2 KB, CSS
  about 1.4 KB under them at the end of this change): the next widget
  added to `SettingsKit.jsx` or `settings.css` belongs in a lazy module.
