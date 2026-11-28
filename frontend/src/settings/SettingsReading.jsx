// Settings › Reading & editing (docs/dev/settings.md): how PDFs show, how
// they come in and how a replaced PDF's highlights find their text again,
// how notes behave, and recordings. How search opens is the search panel's own
// toggle (search/SearchPanel.jsx), which remembers the page's choice.
import React from "react";
import { T, t, tn } from "../shared/i18n/i18n.js";
import { Section, Row, Toggle, Segmented } from "./SettingsKit";
import { PaneHead, Stepper } from "./SettingsPaneKit";
import { SECTION_PREFS } from "./sectionPrefs.js";
import { useJumpTo, useSettingsNav } from "./settingsNav.js";
import { MATCHING_PRESETS, matchingPreset } from "./highlightMatching.js";
import { Collapse } from "../shared/ui/MotionWidgets";
import { IS_DESKTOP } from "../shared/lib/connector.js";
import { PREFS } from "../app/prefDefs.js";
import {
  ArrowUpDownIcon, BookIcon, ChevronRightIcon, CloudDownloadIcon, CornerDownLeftIcon, FolderPlusIcon, HardDriveIcon, HighlightIcon,
  HistoryIcon, LinkIcon, MicIcon, MoveHorizontalIcon, MoveVerticalIcon, PagesIcon, PaperIcon, RulerIcon, SlidersIcon, TextSearchIcon,
} from "../shared/ui/Icons";
import "./reading.css";

// The two numbers under Custom, by their rows' labels: a jump to either (a
// search for it) unfolds them.
const MATCHING_DETAILS = [T("Apply a rough match from"), T("Match exactly below")];

// Highlight matching: a word for how closely a replaced PDF's text must
// match for a highlight to move (MATCHING_PRESETS), or Custom, which
// unfolds the two numbers it stands for, rows nested under it, each with
// its icon as Translate with's Reasoning effort has, so they read as its
// own and not as the card's next rows. Custom shows while the stored pair
// is no preset's, or once picked (a preset picked folds it again); the
// server reads the two from the profile as a run starts.
function HighlightMatching({ value }) {
  const preset = matchingPreset(value.relocateMinMatch, value.relocateExactChars);
  const [custom, setCustom] = React.useState(false);
  const [still, setStill] = React.useState(false);
  useJumpTo(MATCHING_DETAILS.map((label) => t(label)), () => {
    setStill(true); // the jump scrolls to the row at once: no unfolding under it
    setCustom(true);
  });
  const open = custom || preset === "custom";
  const pick = (id) => {
    setStill(false);
    if (id === "custom") { setCustom(true); return; }
    const [, , chosen] = MATCHING_PRESETS.find(([key]) => key === id);
    setCustom(false);
    value.setRelocateMinMatch(chosen.min);
    value.setRelocateExactChars(chosen.exact);
  };
  return <>
    <Row
      icon={TextSearchIcon}
      label={t("Highlight matching")}
      hint={t("How closely changed text must match for a highlight to move")}
      title={t("When a page's PDF is replaced, each highlight's text is looked for in the new file. A passage that changed a little (a renumbered citation, a reworded phrase) moves there when it reads alike enough, drawn dashed until you accept it; one less alike stays where it was, drawn hollow. Strictly moves only what is found unchanged; Loosely also moves what changed more. A change applies from the next replacement or Find highlights in this PDF.")}
    >
      <Segmented value={open ? "custom" : preset} onChange={pick}
        options={[...MATCHING_PRESETS.map(([id, label]) => [id, label]), ["custom", T("Custom")]]} />
    </Row>
    <Collapse open={open} still={still} className="matchingDetails">
      <div className="setSubRows">
        <Row
          icon={SlidersIcon}
          label={t("Apply a rough match from")}
          hint={t("How alike a changed passage must read to move")}
          title={t("A passage that changed moves when it reads at least this alike, drawn dashed until you accept it. At 100% only a passage found exactly moves.")}
        >
          <Stepper label={t("Apply a rough match from")} value={value.relocateMinMatch} onChange={value.setRelocateMinMatch} min={50} max={100} step={5}
            format={(v) => `${v}%`} reset={PREFS.relocateMinMatch.default} />
        </Row>
        <Row
          icon={RulerIcon}
          label={t("Match exactly below")}
          hint={t("A shorter passage moves only where it is found unchanged")}
          title={t("A short passage that changed could pass for many places in the new file, so a highlight's text shorter than this many characters moves only where it is found exactly as it was. 0 lets every passage match roughly.")}
        >
          <Stepper label={t("Match exactly below")} value={value.relocateExactChars} onChange={value.setRelocateExactChars} min={0} max={60} step={1}
            format={(v) => tn("{n} character", "{n} characters", v)} reset={PREFS.relocateExactChars.default} />
        </Row>
      </div>
    </Collapse>
  </>;
}

// Transcribe recordings writes through the Speech to text connection
// (Models › What each task uses), which its line leads to: "Speech to
// text ›" while a connection transcribes (`aiInfo.transcribe`), "Needs a
// Speech to text connection · Set up ›" while none does, so the switch
// never sits on doing nothing unexplained. Before the models' first answer
// it says nothing is missing.
function TranscribeRecordings({ value }) {
  const nav = useSettingsNav();
  const info = value.models?.aiInfo;
  const missing = !!info && !info.transcribe;
  const link = nav?.has("ai") ? (
    <button type="button" className="readingLink" title={t("Open Models › Speech to text")}
      aria-label={missing ? t("Set up Speech to text") : undefined} onClick={() => nav.go("ai", t("Speech to text"))}>
      {missing ? t("Set up") : t("Speech to text")}<ChevronRightIcon size={10} aria-hidden="true" />
    </button>
  ) : null;
  const words = missing ? t("Needs a Speech to text connection") : t("Write the spoken words under a recording");
  return (
    <Toggle
      label={t("Transcribe recordings")}
      icon={MicIcon}
      hint={link ? <>{words}{" · "}{link}</> : words}
      title={t("When a recording stops, a background job writes its transcript under the recording block, one paragraph per stretch of speech, each linked to its moment; it uses the Speech to text connection (Models). A recording can also be transcribed from its menu.")}
      checked={value.recordingTranscribe}
      onChange={value.setRecordingTranscribe}
    />
  );
}

// The pane: App's papers bag (`value`).
export function ReadingPane({ value }) {
  return <>
    <PaneHead icon={BookIcon} title={t("Reading & editing")} />
    <Section title={t("Viewing PDFs")} scope="account" prefs={SECTION_PREFS.reading["Viewing PDFs"]}>
      {/* The row's icon stays put; each choice draws its own direction. */}
      <Row
        icon={PagesIcon}
        label={t("Page direction")}
        hint={t("Pages one under another, or side by side")}
        title={t("Down lays a PDF's pages one under another and scrolls them up and down. Across lays them side by side and scrolls them sideways, each page fitting the viewer whole at Fit page; a mouse wheel turned down moves them across.")}
      >
        <Segmented value={value.pdfFlow} onChange={value.setPdfFlow}
          options={[["down", T("Down"), MoveVerticalIcon], ["across", T("Across"), MoveHorizontalIcon]]} />
      </Row>
      <Toggle
        icon={ArrowUpDownIcon}
        label={t("Smooth wheel scrolling")}
        hint={t("Glide one mouse-wheel notch at a time instead of jumping")}
        title={t("In the PDF viewer, each notch of a mouse wheel scrolls in a short glide. Touchpads and precise wheels scroll smoothly either way and are left as they are.")}
        checked={value.smoothWheel}
        onChange={value.setSmoothWheel}
      />
    </Section>
    <Section title={t("Opening & replacing PDFs")} scope="account" prefs={SECTION_PREFS.reading["Opening & replacing PDFs"]}>
      <Row
        icon={HighlightIcon}
        label={t("Annotations inside a PDF")}
        hint={t("They become Gamma highlights; the file keeps or drops its own")}
        title={t("Highlights, notes and rectangles saved inside a PDF file (a Gamma export, SumatraPDF, Acrobat…) are imported as Gamma highlights. Keep in file leaves the file untouched (the viewer hides them); Remove from file rewrites the stored PDF without them.")}
      >
        <Segmented value={value.embAnnots} onChange={value.setEmbAnnots}
          options={[["hide", T("Keep in file")], ["strip", T("Remove from file")]]} />
      </Row>
      <Toggle
        icon={CloudDownloadIcon}
        label={t("Open-access fallback")}
        hint={t("Fetch a free copy when a publisher blocks the PDF")}
        title={t("When a publisher PDF is paywalled or refuses to download, load a legal open-access copy instead — usually the arXiv version. A note tells you when the substitute isn't the published version.")}
        checked={value.oaFallback}
        onChange={value.setOaFallback}
      />
      <Toggle
        icon={PaperIcon}
        label={t("Auto-fetch metadata")}
        hint={t("Title, authors and BibTeX on first open")}
        title={t("Look up title, authors, venue and BibTeX the first time a paper opens (arXiv → DOI → AI). Turn this off to fetch only via the refresh button in the metadata popover.")}
        checked={value.metaAutoFetch}
        onChange={value.setMetaAutoFetch}
      />
      <Toggle
        icon={HardDriveIcon}
        label={t("Save external PDFs")}
        hint={t("Keep a server copy of PDFs opened from a URL")}
        title={t("Keep a server copy of PDFs opened from a URL, so they load instantly next time and survive dead links.")}
        checked={value.pdfSaveLocal}
        onChange={value.setPdfSaveLocal}
      />
      {/* Only the desktop app reads it, from the account's profile on the
          server it opens a file on (desktop/lib/systemFiles.js addsToLibrary). */}
      {IS_DESKTOP ? (
        <Toggle
          icon={FolderPlusIcon}
          label={t("Add opened PDFs to the library")}
          hint={t("In the desktop app, a PDF opened from this computer goes into the library")}
          title={t("Off, a PDF the desktop app opens from this computer is read where it lies, under Opened files, and Add to library… stores it when you want to keep it. On, every PDF opened that way is stored in the library at once.")}
          checked={value.openAddsToLibrary}
          onChange={value.setOpenAddsToLibrary}
        />
      ) : null}
      {/* How a replacement's run finds each highlight's text in the new
          file: the server reads both thresholds from the account's profile
          as a run starts (docs/dev/highlight_relocation.md); a run already
          done keeps its own. */}
      <HighlightMatching value={value} />
    </Section>
    <Section title={t("Notes")} scope="account" prefs={SECTION_PREFS.reading["Notes"]}>
      {/* The keys Enter and Shift+Enter swap; Settings → Keyboard lists them
          in the order this sets (app/commands.js fixedKeys). */}
      <Row icon={CornerDownLeftIcon} label={t("Enter makes")}
        hint={value.enterNewBlock ? t("Shift+Enter inserts a new line") : t("Shift+Enter creates a new note")}>
        <Segmented value={value.enterNewBlock ? "note" : "line"}
          onChange={(choice) => value.setEnterNewBlock(choice === "note")}
          options={[["note", T("New note")], ["line", T("New line")]]} />
      </Row>
      <Toggle
        icon={LinkIcon}
        label={t("Linked from")}
        hint={t("List the pages whose notes link to this one")}
        title={t("Under a page's notes, a “Linked from” section lists the notes elsewhere that [[link]] to this page, grouped by page; a click opens the linking note. Off leaves the notes to end the page.")}
        checked={value.backlinksVisible}
        onChange={value.setBacklinksVisible}
      />
    </Section>
    <Section title={t("Recordings")} scope="account" prefs={SECTION_PREFS.reading["Recordings"]}>
      <Row
        icon={HistoryIcon}
        label={t("Replay lead-in")}
        hint={t("Tapping your writing replays from this long before it")}
        title={t("Tapping handwriting or a note while a recording plays starts the audio a few seconds before the moment it was written, so the words that led up to it are heard too. The player's writing skips and a bookmark use the same lead-in.")}
      >
        <Stepper label={t("Replay lead-in")} value={value.replayLeadIn} onChange={value.setReplayLeadIn} min={0} max={15} step={1}
          format={(v) => tn("{n} second", "{n} seconds", v)} reset={PREFS.replayLeadIn.default} />
      </Row>
      <TranscribeRecordings value={value} />
    </Section>
  </>;
}
