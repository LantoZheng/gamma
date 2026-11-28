// Settings → Toolbars: what the bars offer, in which order and where —
// the top bar's buttons and the viewer strip's tools, each configured on a
// miniature of its bar (BarConfigurator, docs/dev/settings.md "Bars: order
// and modes"), the page header's Export button beside a picture of the
// page's title row, then the text highlighters, the strip's and the
// selection bar's buttons (TextHighlighters). How things look stays in
// Appearance; the `topbar`, `viewer-tools` and `highlighters` entry points
// open this pane at their section, and `topbar:<id>` / `viewer-tools:<id>`
// (Customize… on an item) at that item's chip, selected
// (settingsNavigation.js).
import React from "react";
import { Section, Toggle } from "./SettingsKit";
import { PaneHead } from "./SettingsPaneKit";
import { BarConfigurator, BarNote, GlyphStack, PageHeaderPreview } from "./BarConfigurator";
import { TextHighlighters } from "./TextHighlighters";
import { PaneIndex } from "./PaneIndex.jsx";
import { SECTION_PREFS } from "./sectionPrefs.js";
import { useSettingsNav } from "./settingsNav.js";
import {
  ExportIcon, FileTextIcon, FitWidthIcon, HighlightIcon, LanguagesIcon, MenuIcon, MicIcon, MonitorIcon, PanelTopIcon, PenIcon, SettingsIcon,
  SheetIcon, TextCursorIcon, ZoomInIcon, ZoomOutIcon,
} from "../shared/ui/Icons";
import { TOPBAR } from "../app/topbarItems.js";
import { TOPBAR_ICONS } from "../app/topbarIcons.js";
import { VIEWER_TOOLS, toolWhere } from "../app/viewerToolItems.js";
import { VIEWERS } from "../documents/viewers.js";
import { HighlighterGlyph } from "../pdf/MarkTools.jsx";
import { DEFAULT_PALETTE, normalizePalette } from "../shared/model/palette.js";
import { t } from "../shared/i18n/i18n.js";

// The strip's glyph per item of app/viewerToolItems.js (the top bar's are
// app/topbarIcons.js, which the panes' stand-ins share): a new item there
// is a new chip here, given its glyph below. The Inbox's chip is only for
// an account that has one.
const VIEWER_TOOL_ICONS = {
  zoom: ZoomInIcon, ink: PenIcon, record: MicIcon, highlighter: HighlightIcon, translate: LanguagesIcon, paper: SheetIcon, notesView: FileTextIcon,
  selectMode: TextCursorIcon,
};
// The strip's previews: each viewer whose strip has tools
// (documents/viewers.js), by its word.
const STRIP_PREVIEWS = Object.keys(VIEWERS).filter((kind) => VIEWERS[kind].tools.length).map((kind) => [kind, VIEWERS[kind].word]);
const ZOOM_TRIO = [ZoomOutIcon, ZoomInIcon, FitWidthIcon];

// A phone's bottom bar has no room for some items: their card says so,
// by More's glyph.
const topbarNote = (item) => (item.phone === false
  ? <BarNote icon={MenuIcon}>{t("On a phone it is always in More")}</BarNote> : null);
// A strip tool's card says which viewers have it; the preview fades it
// where the viewer shown lacks it.
const stripNote = (item) => <BarNote icon={MonitorIcon}>{toolWhere(item)}</BarNote>;
const stripFade = (item, kind) => (VIEWERS[kind]?.tools.includes(item.id) ? "" : t("Not in the {viewer} viewer", { viewer: t(VIEWERS[kind].word) }));

export function ToolbarSettings({ value }) {
  const nav = useSettingsNav();
  const palette = normalizePalette(value.palette) || DEFAULT_PALETTE;
  const hl = value.textHighlighter;
  const strip = VIEWER_TOOLS.read(value.viewerTools);
  // The strip draws Zoom's three buttons together, and a button per shown
  // text highlighter, in its look.
  const stripGlyph = (item) => {
    if (item.id === "zoom") return <GlyphStack icons={ZOOM_TRIO} />;
    if (item.id !== "highlighter" || !hl?.shown?.length) return null;
    return (
      <span className="barMarks">
        {hl.shown.map((p) => <span key={p.id} className="barMark"><HighlighterGlyph preset={p} size={14} /></span>)}
      </span>
    );
  };
  // The text highlighter buttons' card leads to the highlighters.
  const stripExtra = (item) => (item.id === "highlighter" && nav ? (
    <button type="button" className="uiBtn sm" onClick={() => nav.go("highlighters")}>
      <SettingsIcon size={14} />{t("Edit highlighters…")}
    </button>
  ) : null);
  return (
    <div className="toolbarSettings">
      <PaneHead icon={PanelTopIcon} title={t("Toolbars")} />
      <PaneIndex sections={[t("Top bar"), t("Page header"), t("Viewer tools"), t("Text highlighters")]} />

      <BarConfigurator frame="topbar" title={t("Top bar")} scope="account" prefs={SECTION_PREFS.toolbars["Top bar"]}
        bar={TOPBAR} value={value.topbar} onChange={value.setTopbar} setStatus={value.setStatus} icons={TOPBAR_ICONS}
        filter={(item) => item.id !== "inbox" || value.hasInbox} note={topbarNote}
        resetSaid={t("Top bar reset.")}
        resetTitle={t("Every button back on the bar in the default order, the sync pill on synced pages, and the page's own buttons in each pane while pages are side by side")} />

      {/* the buttons beside a page's title, of which only Export may be turned off */}
      <Section title={t("Page header")} scope="account" prefs={SECTION_PREFS.toolbars["Page header"]}>
        <PageHeaderPreview exportOn={!!value.pageExportButton} />
        <Toggle icon={ExportIcon} label={t("Export button")}
          hint={t("Beside the page's title; Export… stays in the View menu either way")}
          title={t("Shows an Export button among the buttons beside a page's title. It opens the Export dialog for that page, as Export… in the View menu does, which stays there either way.")}
          checked={value.pageExportButton} onChange={value.setPageExportButton} />
      </Section>

      <BarConfigurator frame="strip" title={t("Viewer tools")} scope="account" prefs={SECTION_PREFS.toolbars["Viewer tools"]}
        bar={VIEWER_TOOLS} value={value.viewerTools} onChange={value.setViewerTools} setStatus={value.setStatus} icons={VIEWER_TOOL_ICONS}
        previews={STRIP_PREVIEWS} fade={stripFade} glyph={stripGlyph} note={stripNote} extra={stripExtra}
        resetSaid={t("Viewer tools reset.")}
        resetTitle={t("Every tool back on the viewer's strip, in the default order")} />

      <TextHighlighters hl={hl} presets={value.highlightPresets} palette={palette}
        stripHidden={strip.modes.highlighter === "hidden"}
        onShowStrip={() => value.setViewerTools(VIEWER_TOOLS.setMode(strip, "highlighter", "always"))} />
    </div>
  );
}
