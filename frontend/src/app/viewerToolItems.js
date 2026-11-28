// The viewer's side strip (the PDF's and the notebook's, Settings →
// Toolbars › Viewer tools): its configurable items in the strip's
// default order. Pure (no React, no DOM), so node tests it
// (tests/viewerToolItems.test.mjs): App places the strip's buttons with
// VIEWER_TOOLS.place, the pane draws them on a miniature of the strip and
// drags them into order (settings/BarConfigurator.jsx).
//
// The `viewerTools` preference (app/prefDefs.js) is a bar layout
// (shared/model/barLayout.js), { order, modes }, each item "always" on the
// strip or "hidden": a row of the ⋯ menu at the strip's end, which shows
// while some tool that applies here is hidden. A tool in use stays on the
// strip whatever its mode (App pins it): Record while recording, Translate
// while it translates or shows a translation, the pen while its tools are
// open, the armed text highlighter (its button alone) while one is on.
// Translate hidden is how the translate button is turned off.
//
// The default order is the strip's own: the PDF and the notebook viewer
// share the run up to Record, in the same places, so the viewer tours
// teach it once; what only one of them has comes after. Which viewers have
// a tool is documents/viewers.js's (`tools`), which `toolWhere` words for
// Settings; whether it applies to the open one (a touch screen's selection
// mode, nothing to draw with on a read-only page) is App's to say.
import { T } from "../shared/i18n/locales.js";
import { localeTag, t, tn } from "../shared/i18n/i18n.js";
import { defineBar } from "../shared/model/barLayout.js";
import { VIEWERS } from "../documents/viewers.js";

// Each item: `id` (its key in the preference, and its data-guide after
// "viewer."), `label` and `hint` (its Settings card and search entry),
// `keywords` (English synonyms for the settings search), `modes` (the
// choices offered, in the bar's order; the first, Shown, the default), and
// `touch` for one App offers on touch screens alone.
export const VIEWER_TOOL_ITEMS = Object.freeze([
  {
    id: "zoom", label: T("Zoom"),
    hint: T("Zoom out, zoom in and fit to width, together"),
    keywords: "zoom in out fit width magnify scale",
    modes: ["always", "hidden"],
  },
  {
    id: "ink", label: T("Handwriting tools"),
    hint: T("The pen, highlighter, eraser and the rest of the markup strip"),
    keywords: "pen pencil ink draw markup highlighter eraser",
    modes: ["always", "hidden"],
  },
  {
    id: "record", label: T("Record audio"),
    hint: T("What you write meanwhile replays in step with it"),
    keywords: "microphone mic audio recording voice",
    modes: ["always", "hidden"],
  },
  {
    id: "highlighter", label: T("Text highlighter buttons"),
    hint: T("A button per text highlighter; with one on, a selection is marked at once"),
    keywords: "highlight marker colour color select text quick preset underline wavy squiggly strikethrough definition question copy duplicate",
    modes: ["always", "hidden"],
  },
  {
    id: "translate", label: T("Translate"),
    hint: T("The page in another language"),
    keywords: "translation language translated view translation button translate button shortcut",
    modes: ["always", "hidden"],
  },
  {
    id: "paper", label: T("Notebook paper"),
    hint: T("A page's size, pattern and color"),
    keywords: "paper sheet ruled grid lined background",
    modes: ["always", "hidden"],
  },
  {
    id: "notesView", label: T("Notes view"),
    hint: T("The pages among the notes"),
    keywords: "notes outline back to notes",
    modes: ["always", "hidden"],
  },
  {
    id: "selectMode", label: T("Selection mode"),
    hint: T("A drag selects text, or draws an area note"),
    keywords: "select text rectangle area touch finger",
    modes: ["always", "hidden"], touch: true,
  },
]);

// The strip (shared/model/barLayout.js): the preference's default and
// codec, the edits its Settings miniature makes, and where each item goes.
export const VIEWER_TOOLS = defineBar(VIEWER_TOOL_ITEMS, {
  tips: { hidden: T("Hidden, it is in the ⋯ menu at the end of the strip") },
});

// The viewers whose strip has a tool (documents/viewers.js), in the
// registry's order.
export const toolViewers = (id) => Object.keys(VIEWERS).filter((kind) => VIEWERS[kind].tools.includes(id));

// Where a tool applies, in words, from the viewers that have it: "In the
// PDF and Notebook viewers", and ", on touch screens" for a `touch` one.
export function toolWhere(item) {
  const kinds = toolViewers(item.id);
  const list = new Intl.ListFormat(localeTag(), { type: "conjunction" }).format(kinds.map((kind) => t(VIEWERS[kind].word)));
  const where = tn("In the {list} viewer", "In the {list} viewers", kinds.length, { list });
  return item.touch ? t("{where}, on touch screens", { where }) : where;
}
