// The building blocks every settings pane is composed from — and nothing
// else: PaneHead › Section › Row/Toggle for the panes themselves, SubDialog ›
// Step/Field/DialogButtons for the editor dialogs they open, NavAccountCard
// on the rail, plus the small shared controls (Segmented,
// PictureChoices/IconChoices/GlyphChoices, ToggleGroup, Stepper, UnitInput, CharSlider,
// PasswordInput, TestResult, CopyField, AccountPicker, PersonRow, Stat/StatText, Empty, Caption, FormNotice,
// WorkspaceFolder, QuotaMeter/PercentMeter, RingMeter/StorageRing).
// New settings UI should reuse these; bespoke classes are for layout only.
// The bigger widgets are modules of their own, so they ship with the lazy
// Settings chunk rather than the startup one this file is in: ScrollBox
// (and FilterField), Timeline, SearchSelect, LogBox, PaneIndex, and the
// Keyboard pane's KeyBinding (ShortcutBrowser.jsx).
import React from "react";
import { API, apiJson, copyText, fmtBytes } from "../shared/lib/utils";
import { AlertCircleIcon, CheckIcon, ChevronRightIcon, CopyIcon, EyeIcon, EyeOffIcon, MonitorIcon, RefreshIcon, ShieldIcon, UserIcon, XIcon } from "../shared/ui/Icons";
import { composing } from "../shared/lib/hotkeys.js";
import { UsageRing } from "../shared/ui/UsageRing.jsx";
import { useInMenu } from "../shared/ui/Menus";
import { backdropPress } from "../shared/ui/press.js";
import { BROWSER_TAG, profileSyncState, spinningTag } from "./syncState.js";
import { CHARS_MAX, CHARS_MIN, SLIDER_STEPS, charsOf, fromSlider, pageCount, toSlider } from "./charBudget.js";
import { t, tn } from "../shared/i18n/i18n.js";
import { fmtTokens } from "../chat/tokenUsage";
import { DialogOverlay } from "../shared/ui/Surfaces";
import { IconSwap, useSlidingPill } from "../shared/ui/MotionWidgets";
import { useScrollEdges } from "../shared/ui/scrollEdges.js";

// The dialog's unsaved edits: {current: Map(key → {discard, label, save}),
// changed()}, provided by SettingsDialog, whose guard asks before a pane
// with one is left or the dialog closed.
export const SettingsDraftContext = React.createContext(null);

// Registers an editor's unsaved edits while `dirty`. `label` names it in the
// question ("Chat › Prompts has unsaved edits."); `save` (may return a
// promise) lets the question offer Save beside Keep editing and Discard
// changes: the navigation goes on once every draft it saved is clean.
export function useSettingsDraft(key, dirty, discard, { label, save } = {}) {
  const drafts = React.useContext(SettingsDraftContext);
  React.useEffect(() => {
    if (!drafts) return undefined;
    if (dirty) drafts.current.set(key, { discard, label, save });
    else drafts.current.delete(key);
    drafts.changed?.();
    return () => { drafts.current.delete(key); drafts.changed?.(); };
  }, [drafts, key, dirty, discard, label, save]);
}

// A form's draft over a value read from the server (`saved`, null until it
// is in): it starts from `initial(saved)`, `empty` before, and follows the
// value when it is read again in place or another section saves it,
// unless it was edited since (it then differs from what the earlier value
// gave), so a refresh never takes away what is being typed. It follows in
// the render that brings the value, so no frame shows the form as edited.
const sameDraft = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function useDraftOf(saved, initial, empty) {
  const [state, setState] = React.useState(() => ({ base: saved, draft: saved ? initial(saved) : empty }));
  if (state.base !== saved) {
    const was = state.base;
    const follow = !!saved && (!was || sameDraft(state.draft, initial(was)));
    setState({ base: saved, draft: follow ? initial(saved) : state.draft });
  }
  const setDraft = React.useCallback((next) => {
    setState((now) => ({ ...now, draft: typeof next === "function" ? next(now.draft) : next }));
  }, []);
  return [state.draft, setDraft];
}

// A pane's header: icon, title (the pane's h2), one line of context
// (children). A page one level down names its way back as breadcrumbs
// before the title — `crumbs` are [{label, onClick, ariaLabel}] — and
// `action` is a control at the head's end (the workspace page's Open
// workspace). On the grid (settings.css): the icon tile on the column's
// start, the title 12 after it, the head gap below its hairline.
export function PaneHead({ icon: Icon, title, crumbs, action, children }) {
  return (
    <div className="setHead" data-setting={title}>
      <span className="setHeadIcon"><Icon size={16} /></span>
      <div className="settingText">
        <h2 className="settingsPaneTitle">
          {(crumbs || []).map(({ label, onClick, ariaLabel }) => (
            <React.Fragment key={label}>
              <button type="button" className="crumbBtn setCrumb" aria-label={ariaLabel} title={ariaLabel} onClick={onClick}>{label}</button>
              <span className="crumbSep" aria-hidden="true">›</span>
            </React.Fragment>
          ))}
          {title}
        </h2>
        {children ? <span className="settingsPaneHint">{children}</span> : null}
      </div>
      {action ? <span className="setHeadAction">{action}</span> : null}
    </div>
  );
}

// `scope` tags where the section's settings live: "account" (they follow
// the signed-in account, app/prefDefs.js) or "browser" (this device only).
// An account section also names the preferences it holds (`prefs`, from
// settings/sectionPrefs.js), and its tag reads their live sync state from
// SettingsSyncContext ({local, cloud, refresh}, provided by the dialog;
// settings/syncState.js). At rest an account section shows no tag at all
// (every account section would say the same; Account & sync's Settings sync
// row says it once): it appears only while it has something to say —
// saving, not saved, not synced — and a browser section always says
// "browser". The sentence is its hover title and accessible name. The
// quiet tag stays in the header, hidden, its `data-scope` and `data-sync`
// still there for tests.
export const SettingsSyncContext = React.createContext(null);
const SYNC_ICONS = { monitor: MonitorIcon, refresh: RefreshIcon, alert: AlertCircleIcon };

// A save takes about a second; the spinner it starts keeps turning at least
// this long, so the feedback is seen rather than flickered.
const MIN_SPIN_MS = 700;

function useMinimumSpin(spin) {
  const [held, setHeld] = React.useState(false);
  const since = React.useRef(0);
  React.useEffect(() => {
    if (spin) { since.current = Date.now(); setHeld(true); return undefined; }
    const left = MIN_SPIN_MS - (Date.now() - since.current);
    if (left <= 0) { setHeld(false); return undefined; }
    const timer = setTimeout(() => setHeld(false), left);
    return () => clearTimeout(timer);
  }, [spin]);
  return spin || held;
}

// Exported for a pane whose one account list has no section head of its
// own (Keyboard: the tag sits in its bar beside Reset all).
export function ScopeTag({ scope, prefs }) {
  const sync = React.useContext(SettingsSyncContext);
  const read = scope === "account" ? profileSyncState(sync?.local, sync?.cloud, prefs) : BROWSER_TAG;
  const spinning = useMinimumSpin(read.spin);
  const tag = spinning && !read.spin ? spinningTag(read) : read;
  const Icon = SYNC_ICONS[tag.icon];
  if (!Icon && !tag.label) return <span className="setScope" hidden data-scope={scope} data-sync={tag.state} />;
  const where = tag.state === "browser" ? t("Browser setting") : t("Account setting");
  return (
    <span className={`setScope ${tag.tone} ${tag.spin ? "mirrorSpin" : ""}`} data-scope={scope} data-sync={tag.state}
      role="img" aria-label={t("{where}. {title}", { where: where, title: tag.title })} title={tag.title}>
      {Icon ? <Icon size={14} /> : null}{tag.label}
    </span>
  );
}

// How a Section looks where it is: "flat" (a label and a hairline rule over
// sibling rows: the share popover, a consent page, an editor dialog) or
// "card" (the Settings dialog's panes, SettingsDialog provides it: the label
// above, the rows grouped in one rounded card). SubDialog sets it back to
// "flat" for what it holds.
export const SectionLookContext = React.createContext("flat");

// `guide`: a data-guide anchor id (guide/anchors.js) for the whole section,
// header and rows, which then sit in one box a tour can point at.
// `tone="danger"`: the "Danger zone" of a pane or dialog — a red label over
// its rows in a red-edged box (flat: with a red rule; a card: its edge red).
// Its buttons are `uiBtn sm danger` (red at rest) and each row's hint says
// what is lost.
// `tag`: a uiTag after the title (Backups › Backup destinations' admin tag, a far
// computer's Connected or Offline), so the title stays the section's name.
// In a card the header (`.setSection.card`, the jump target, data-setting
// on it) is followed by the card (`.setGroup`) holding the children; `plain`
// keeps the card's header but not the card, for a widget that is its own
// surface (a timeline, a bar's miniature, stat tiles, a table). A section
// without children draws no card; one without a title, tag, scope or
// action draws no header: a pane that is one card (Network proxy), which
// a heading would only name again. The label is an h3, and a card under
// a named header is a group it names (role="group", aria-labelledby).
// `density="compact"`: the card's rows are a compact list's (one line
// each, --layout-row-compact high: shortcuts, pickers), not setting rows.
// `density="media"`: a card of media rows (connections, people) that also
// holds setting rows: those take the media lead (their words on S2m), so
// every row of the card stands on one text line.
export function Section({ title, tag, scope, prefs, action, guide, tone, plain = false, density, children }) {
  const danger = tone === "danger";
  const card = React.useContext(SectionLookContext) === "card";
  const id = React.useId();
  const named = !!(title || tag);
  const head = !title && !tag && !scope && !action ? null : (
    <div className={`setSection${card ? " card" : ""}${danger ? " danger" : ""}`} data-setting={title}>
      {named ? <h3 className="setSectionLabel" id={id}>{title}{tag}</h3> : <span className="setSectionLabel" />}
      {card ? null : <span className="setSectionRule" />}
      {scope ? <ScopeTag scope={scope} prefs={prefs} /> : null}
      {action}
    </div>
  );
  const rows = !card ? (danger ? <div className="setDangerBox">{children}</div> : children)
    : plain || !React.Children.toArray(children).length ? children
      : <div className={`setGroup${danger ? " danger" : ""}${density ? ` ${density}` : ""}`}
        {...(head && named ? { role: "group", "aria-labelledby": id } : {})}>{children}</div>;
  const body = <>{head}{rows}</>;
  return guide ? <div className="setSectionGroup" data-guide={guide}>{body}</div> : body;
}

// Keep the row compact: icon, label, short hint, and a shared control.
// Longer explanations use the native hover tooltip. `scope="browser"` tags
// the one row of an account section whose value stays with this browser.
// `wide`: the control goes on a second line under the text, spanning to the
// row's end — a list to type (a textarea) or a pair of fields
// (.setFieldPair); a lone field and its button stay in the control slot.
// With no `icon` (a dialog's switch) the row is `noIcon` and gives up the
// icon's column. `tag`: a uiTag after the label, the row's state in a word
// (Server › Public server URL's confirmed), so the control slot keeps the
// width for the control. Anything else (a data-* attribute a test or a list
// finds the row by) goes on the row, as PersonRow's does; a row named by
// data rather than a setting (a workspace's) passes `data-setting={null}`,
// so a jump to a section of the same name never lands on it. A row whose
// control is one small button (Report…, Open, Edit…) is `btnRow`: on a
// narrow pane it keeps the button beside its words, as a switch row does,
// rather than under them (settings.css). A row with a hint is `hasHint`: in
// a card its icon then stays on the label's line as the row grows.
const loneButton = (children) => {
  const only = React.Children.toArray(children);
  if (only.length !== 1 || !React.isValidElement(only[0]) || !["button", "a"].includes(only[0].type)) return false;
  const classes = String(only[0].props.className || "").split(/\s+/);
  return classes.includes("uiBtn") && classes.includes("sm");
};
export function Row({ icon: Icon, label, hint, title, scope, tag = null, wide = false, className = "", children, ...rest }) {
  const lone = !wide && loneButton(children);
  return (
    <div className={`settingRow setRow${wide ? " wide" : ""}${lone ? " btnRow" : ""}${Icon ? "" : " noIcon"}${hint ? " hasHint" : ""} ${className}`} data-setting={label} title={title} {...rest}>
      {Icon ? <span className="setIcon"><Icon size={16} /></span> : null}
      <div className="settingText">
        <span className="settingLabel">{label}{tag}{scope ? <ScopeTag scope={scope} /> : null}</span>
        {hint ? <span className="settingDesc">{hint}</span> : null}
      </div>
      {children}
    </div>
  );
}

// A name typed in place (a colour group's, a highlight preset's): the field
// keeps what is typed, spaces and all, and hands it on trimmed when it
// loses the focus or on Enter; an empty one leaves the name as it was
// (with `allowEmpty`, hands on "": a name that may be none, a text
// highlighter's), and Escape puts it back. A value that normalizes as it
// is set (trimming each keystroke) would eat a space typed before the next
// word. `onDone`: a field shown only while a name is being changed (Local
// agents' Rename): called once the field is left, after Enter or a blur has
// handed the name on, or after Escape, which hands nothing on.
export function NameInput({ value, onCommit, onDone, allowEmpty = false, ...rest }) {
  const [draft, setDraft] = React.useState(null);
  const cancelled = React.useRef(false);
  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    if ((next || allowEmpty) && next !== value) onCommit(next);
  };
  const leave = () => {
    if (cancelled.current) { cancelled.current = false; setDraft(null); } else commit();
    onDone?.();
  };
  return (
    <input type="text" {...rest} value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onBlur={leave}
      onKeyDown={(e) => {
        if (composing(e)) return; // an IME's Enter picks its candidate
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape" && onDone) { e.stopPropagation(); cancelled.current = true; e.currentTarget.blur(); }
        else if (e.key === "Escape" && draft !== null) { e.stopPropagation(); setDraft(null); }
      }} />
  );
}

// A switch row: `switchRow` lets a narrow row keep the switch beside its
// text without a :has() over the row's children (ui-design.md "Adding a
// control", item 10). `aria-label` names the switch where its label leans
// on the row it is nested under (a server's switch under that server's
// row: "nas.lan may answer what the agents ask"); else the label does.
export function Toggle({ checked, onChange, disabled, label, "aria-label": name, className = "", ...row }) {
  return (
    <Row label={label} {...row} className={`switchRow ${className}`}>
      <span className="switch">
        <input
          type="checkbox" checked={checked} disabled={disabled} aria-label={name || label}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switchTrack" />
      </span>
    </Row>
  );
}

// Joined pill buttons for a single mutually-exclusive choice; the chosen
// one's frame slides to the next one chosen (useSlidingPill).
// `options` are [value, label, Icon, tooltip]. An option with an icon has
// a compact form, the icon alone with its word kept as the button's name
// (and tooltip, without one of its own): a narrow dock window's header
// turns it on (app.css .dockWindowHeader). A fifth element is a count
// after the label, muted and tabular (a filter's "Errors 3"; null: none).
// It never wraps: on a line too short for it, it scrolls sideways
// (useScrollEdges marks where more hides; settings.css .segGroup), the
// chosen option kept in view.
export function Segmented({ value, onChange, options, disabled }) {
  // In a menu (the table column menu's alignment) its choices are the
  // menu's radio items; anywhere else, pressed buttons.
  const inMenu = useInMenu();
  const ref = React.useRef(null);
  useSlidingPill(ref, value);
  useScrollEdges(ref, "x");
  React.useLayoutEffect(() => {
    const group = ref.current;
    const on = group?.querySelector(':scope > [aria-pressed="true"], :scope > [aria-checked="true"]');
    if (!on || group.scrollWidth <= group.clientWidth + 1) return;
    // in the group's own px (an option carries the interface zoom it does not)
    const g = group.getBoundingClientRect(), r = on.getBoundingClientRect();
    const k = group.offsetWidth ? g.width / group.offsetWidth : 1;
    const from = (r.left - g.left) / k - group.clientLeft + group.scrollLeft, to = from + r.width / k;
    if (from < group.scrollLeft) group.scrollLeft = from;
    else if (to > group.scrollLeft + group.clientWidth) group.scrollLeft = to - group.clientWidth;
  }, [value]);
  return (
    <span className="segGroup" ref={ref}>
      <span className="slidePill" aria-hidden="true" />
      {options.map(([val, label, Icon, tip, count]) => (
        <button
          key={val} type="button" title={t(tip || label)} disabled={disabled}
          aria-label={Icon ? (count != null ? `${t(label)} ${count}` : t(label)) : undefined}
          role={inMenu ? "menuitemradio" : undefined}
          aria-checked={inMenu ? value === val : undefined}
          aria-pressed={inMenu ? undefined : value === val}
          className={`uiBtn sm ${value === val ? "on" : ""}`}
          onClick={() => onChange(val)}
        >
          {Icon ? <><Icon size={14} /><span className="segLabel">{t(label)}</span></> : t(label)}
          {count != null ? <span className="segCount">{count}</span> : null}
        </button>
      ))}
    </span>
  );
}

// Compact visual alternatives for a single preference. Previews are decorative;
// labels, descriptions and the pressed state identify each choice accessibly.
// An option's `title` is its tooltip when that says more than its hint.
export function PictureChoices({ label, value, onChange, onConfirm, options, columns = 3 }) {
  return <div className="setPictureChoices" role="group" aria-label={label} style={{ "--picture-columns": columns }}>
    {options.map(({ value: id, label: name, hint, title, preview }) => (
      <button key={String(id)} type="button" className={`uiBtn setPictureChoice${value === id ? " on" : ""}`}
        aria-label={t(name)} aria-description={t(hint)} title={t(title || hint)} aria-pressed={value === id} onClick={() => onChange(id)}
        onDoubleClick={onConfirm ? () => onConfirm(id) : undefined}>
        {preview}
        <span className="setPictureCaption">
          <span className="setPictureName">{t(name)}</span>
          {hint ? <span className="setPictureHint">{t(hint)}</span> : null}
          <span className="setPictureCheck" aria-hidden="true">{value === id ? <CheckIcon size={14} /> : null}</span>
        </span>
      </button>
    ))}
  </div>;
}

// Picture choices whose picture is an icon tile: stacked glyph / name / hint,
// three or four to a row — an audience, an input mode, any small exclusive
// set that reads faster as tiles than as a dropdown. `options` are
// [{value, label, hint, Icon}].
export function IconChoices({ label, value, onChange, options, columns }) {
  return <div className="setIconTiles">
    <PictureChoices label={label} value={value} onChange={onChange} columns={columns || options.length}
      options={options.map(({ value: id, label: name, hint, Icon }) => ({
        value: id, label: name, hint,
        preview: <span className="setTileIcon" aria-hidden="true"><Icon size={20} /></span>,
      }))} />
  </div>;
}

// Picture choices as compact named tiles: a 20 px glyph (a provider's logo)
// beside a one-line name with its hint under it, every tile one height, as
// many to a row as fit at any width — a longer set of named choices (the
// AI connect dialog's services). `options` are [{value, label, hint, glyph}].
export function GlyphChoices({ label, value, onChange, options }) {
  return <div className="setGlyphTiles">
    <PictureChoices label={label} value={value} onChange={onChange}
      options={options.map(({ glyph, ...option }) => ({
        ...option, preview: <span className="setTileGlyph" aria-hidden="true">{glyph}</span>,
      }))} />
  </div>;
}

// A row of small icon + short-name chips, each an independent on/off switch
// (the multi-select counterpart of Segmented): the agent's per-tool
// permissions, any "which of these" choice. `options` are
// [value, label, Icon, tooltip]; `selected` lists the values that are on.
// Chips wrap when the row is narrow, so it fits a settings row's control
// slot and a chat popover alike.
export function ToggleGroup({ selected, onToggle, options, disabled }) {
  const on = new Set(selected || []);
  return (
    <span className="toggleGroup" role="group">
      {options.map(([val, label, Icon, tip]) => (
        <button
          key={val} type="button" title={t(tip || label)} disabled={disabled}
          className={`uiBtn sm ${on.has(val) ? "on" : ""}`}
          aria-pressed={on.has(val)}
          onClick={() => onToggle(val, !on.has(val))}
        >
          {Icon ? <Icon size={14} /> : null}{t(label)}
        </button>
      ))}
    </span>
  );
}

// Draft-aware editor dialog opened from inside the settings surface — same shape as
// the PDF export dialog (reportModal), stacked above the settings overlay.
// Every editor dialog is composed the same way: a title row with its ×,
// then SubDialog › .settingsForm › Step (numbered stages, for flows) or
// Field (label, hint, one control), closed by a DialogButtons footer.
// `closeButton={false}` drops the × (while a step must not be interrupted).
// A close by the backdrop, Escape or × asks first while the draft is edited,
// or while `guard` ({question, keep, leave}) names other work it would lose
// (an upload under way); the footer's Cancel asks only for a draft, or when
// the guard says the Cancel itself destroys something (`cancel: true`: a
// work folder still being made, which it removes). The question takes the
// footer's place.
export function SubDialog({ title, onClose, children, draft, guard = null, className = "", closeButton = true, guide }) {
  const key = React.useId();
  const [initial] = React.useState(() => JSON.stringify(draft));
  const dirty = draft !== undefined && JSON.stringify(draft) !== initial;
  const ask = guard || (dirty ? { label: t("Unsaved changes"), question: t("Discard your unsaved edits?"),
    keep: t("Keep editing"), leave: t("Discard changes") } : null);
  const [confirmClose, setConfirmClose] = React.useState(false);
  if (confirmClose && !ask) setConfirmClose(false); // what it asked about is over (the upload failed)
  const asking = confirmClose && ask;
  const ref = React.useRef(null);
  useSettingsDraft(key, dirty, onClose, { label: title });
  const close = () => ask ? setConfirmClose(true) : onClose();
  const backdrop = backdropPress(close);
  React.useEffect(() => {
    const previous = document.activeElement;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => previous?.focus?.();
  }, []);
  // The focused control gone (the question answered, or what it asked
  // about over; a button disabled while its work runs): the dialog takes
  // the focus back, so Escape and Tab stay its own.
  React.useEffect(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active.disabled) ref.current?.focus({ preventScroll: true });
  });
  return (
    <DialogOverlay className="subDialog" {...backdrop} onClick={(event) => { event.stopPropagation(); backdrop.onClick(event); }}>
      <div className={`reportModal ${className}`} role="dialog" aria-modal="true" aria-label={title} data-guide={guide}
        ref={ref} tabIndex={-1} onClick={(event) => event.stopPropagation()}
        onClickCapture={(event) => {
          if ((dirty || guard?.cancel) && event.target.closest("button")?.textContent.trim() === t("Cancel")) {
            event.preventDefault(); event.stopPropagation(); close();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault(); event.stopPropagation();
            if (confirmClose) setConfirmClose(false); else close();
          }
          if (event.key === "Tab") {
            event.stopPropagation();
            // a tree's or a list's one row in the tab order counts (tabindex 0), and a link (Get a key at…)
            const targets = [...ref.current.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]')]
              .filter((el) => el.getClientRects().length && !el.closest("[inert]"));
            const first = targets[0], last = targets.at(-1);
            if (event.shiftKey && (document.activeElement === first || !targets.includes(document.activeElement))) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { event.preventDefault(); first?.focus(); }
          }
        }}>
        {closeButton ? <div className="settingsDialogHeader" inert={!!asking}>
          <div className="reportModalTitle">{title}</div>
          <button type="button" className="uiClose uiCloseLg" onClick={close} aria-label={t("Close {title}", { title: title })} title={t("Close")}><XIcon size={16} /></button>
        </div> : <div className="reportModalTitle">{title}</div>}
        <div className="settingsDialogContent" inert={!!asking}>
          <SectionLookContext.Provider value="flat">{children}</SectionLookContext.Provider>
        </div>
        {asking ? <div className="settingsUnsaved" role="alertdialog" aria-label={ask.label || ask.question}>
          <span>{ask.question}</span>
          <span className="settingsUnsavedBtns">
            <button className="uiBtn" autoFocus onClick={() => setConfirmClose(false)}>{ask.keep}</button>
            <button className="uiBtn danger" onClick={onClose}>{ask.leave}</button>
          </span>
        </div> : null}
      </div>
    </DialogOverlay>
  );
}

// Numbered stage of a dialog flow (the add/edit-key wizard).
export function Step({ n, title, hint, children }) {
  return (
    <div className="setStep">
      <div className="setStepHead">
        <span className="setStepNum">{n}</span>
        <span className="settingText">
          <span className="setStepTitle">{title}</span>
          {hint ? <span className="settingDesc">{hint}</span> : null}
        </span>
      </div>
      <div className="setStepBody">{children}</div>
    </div>
  );
}

// One labeled control: the label on its own line, one muted hint line under
// it, the control below. A `group` holds several controls (a CopyField and
// a link), so it is a named group rather than a <label>.
export function Field({ label, hint, group = false, children }) {
  const Frame = group ? "div" : "label";
  return (
    <Frame className="setField" {...(group ? { role: "group", "aria-label": label } : {})}>
      <span className="setFieldLabel">{label}</span>
      {hint ? <span className="settingDesc setFieldHint">{hint}</span> : null}
      {children}
    </Frame>
  );
}

const COPIED = t("Copied. You can paste it now.");
const COPY_MANUALLY = t("Select the text above and copy it manually.");

// A read-only code box with the copy button in its corner. A successful copy
// swaps the icon for a check; the status text is visible only when the
// clipboard was refused (the check already says the rest, but the sentence
// stays in the DOM for assistive tech). The box is as tall as its text
// wraps at the width it has (a command on a phone takes three lines, a
// code one), measured again when the text or the width changes, so no
// line is cut and nothing scrolls inside it.
export function CopyField({ label, value, action }) {
  const [status, setStatus] = React.useState("");
  const box = React.useRef(null);
  React.useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let width = -1, frame = 0;
    const fit = () => {
      width = el.clientWidth;
      if (!width) return;  // not laid out yet (a fold opening): measured once it is
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    // A new width is fitted on the next frame: a height set inside the
    // observer's own callback would be a loop it reports as an error.
    const watch = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    });
    watch.observe(el);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); };
  }, [value]);
  React.useEffect(() => setStatus(""), [value]);
  React.useEffect(() => {
    if (status !== COPIED) return undefined;
    const timer = setTimeout(() => setStatus(""), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  const copy = async () => {
    try { setStatus(await copyText(value) ? COPIED : COPY_MANUALLY); }
    catch { setStatus(COPY_MANUALLY); }
  };
  const copied = status === COPIED;
  return <div className="integrationDetails">
    <div className="integrationCode">
      <textarea ref={box} className="aiKeyInput" aria-label={label} readOnly rows={1} value={value}
        onFocus={(event) => event.target.select()} />
      <button type="button" className={`uiBtn sm iconSq integrationCopy${copied ? " on" : ""}`} aria-label={action} title={action} onClick={copy}>
        <IconSwap swap={copied} from={<CopyIcon size={16} />} to={<CheckIcon size={16} />} />
      </button>
    </div>
    <span className={`settingDesc integrationCopyStatus${copied ? " srOnly" : ""}`} role="status">{status}</span>
  </div>;
}

// An editor dialog's footer: its buttons at the end, 8 apart, 24 below
// the block before (settings.css .setDialogBtns), and, while the primary
// one is disabled for want of input, a `footnote` at the start saying what
// is missing ("Fill in the server and its token to continue.").
export function DialogButtons({ footnote, children }) {
  return (
    <div className="reportModalBtns setDialogBtns">
      {footnote ? <span className="setFootnote" role="status">{footnote}</span> : null}
      {children}
    </div>
  );
}

// A Test button's answer, in the AI editor's key-check look: testing, ✓
// what was found, or ✗ why it failed. `test` is null (nothing tried), {busy}
// or {ok, message}; the message may be an element (Network proxy's lines
// carry a route tag). It is its own live region unless `live` is false:
// lines inside one region that reads them out together.
export function TestResult({ test, live = true }) {
  if (!test) return null;
  return (
    <span className={`aiKeyCheck ${test.busy ? "" : test.ok ? "aiTestOk" : "aiKeysError"}`} role={live ? "status" : undefined}>
      {test.busy ? <><span className="transferSpin inline" /> {t("Testing…")}</>
        : <>{test.ok ? <CheckIcon size={14} /> : <XIcon size={14} />} {test.message}</>}
    </span>
  );
}

// A password box with a show/hide eye at its right edge. `className` is the
// input's own class (aiKeyInput in settings forms, loginInput on the login
// page); everything else is passed through to the <input>. The eye is kept
// out of the Tab order so Enter/Tab flow stays input → next control.
// `inputRef` reaches the <input> itself (the login page focuses it).
export function PasswordInput({ className = "aiKeyInput", inputRef, ...props }) {
  const [shown, setShown] = React.useState(false);
  return (
    <span className="pwField">
      <input {...props} ref={inputRef} className={className} type={shown ? "text" : "password"} />
      <button
        type="button" className="ctlBtn pwToggle" tabIndex={-1}
        title={shown ? t("Hide password") : t("Show password")}
        aria-label={shown ? t("Hide password") : t("Show password")}
        aria-pressed={shown}
        onMouseDown={(event) => event.preventDefault()} // keep the input's focus + caret
        onClick={() => setShown((v) => !v)}
      >
        <IconSwap swap={shown} from={<EyeIcon size={16} />} to={<EyeOffIcon size={16} />} />
      </button>
    </span>
  );
}

// Number input with a fixed unit suffix, so "MB" never has to live in the
// label text. Empty string means "inherit" wherever the caller says so.
// Two modes: live (onChange fires per keystroke — for draft state the caller
// buffers itself) or deferred (onCommit fires the raw text on blur/Enter —
// for handlers that clamp into range, so the clamp doesn't fight half-typed
// values: typing "25" into a 1–32 field must not snap at "2").
export function UnitInput({ value, onChange, onCommit, unit, placeholder, min, max, step, onEnter, disabled, label }) {
  const [draft, setDraft] = React.useState(null); // non-null only while editing deferred
  // The draft stays on screen until the commit settles (an async save), then
  // the stored value shows — the parent never needs a `key` remount to reset
  // the box, which would drop a value typed while the save was landing. A
  // value typed after this commit started stays: it is the next commit.
  const commit = async () => {
    if (draft == null) return;
    const sent = draft;
    try { await onCommit(sent); } finally { setDraft((now) => (now === sent ? null : now)); }
  };
  return (
    // A long unit ("M tokens") needs more room than "MB" before the digits
    // run under it: the box keeps clear the suffix's length (settings.css).
    <span className="unitInput" style={unit ? { "--unit-ch": String(unit).length } : undefined}>
      <input
        className="aiKeyInput" type="number" min={min} max={max} step={step} disabled={disabled} aria-label={label}
        placeholder={placeholder} value={onCommit ? (draft ?? String(value ?? "")) : value}
        onChange={(event) => (onCommit ? setDraft(event.target.value) : onChange(event.target.value))}
        onBlur={onCommit ? commit : undefined}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          if (onCommit) event.currentTarget.blur(); // commit via onBlur
          onEnter?.();
        }}
      />
      <span className="unitSuffix">{unit}</span>
    </span>
  );
}

// A −/+ stepper for a small numeric range (the control size): two square
// `uiBtn sm iconSq` buttons around a tabular readout, which says each new
// value to a screen reader (a polite live region). `format` renders the
// value (e.g. as a percentage); steps clamp to [min, max] and round away
// float drift. With `reset` a Reset button follows, off at that value: the
// one way back to it. `label` (the row's label) names the stepper as a
// group, so a screen reader says which number Smaller, Larger and Reset
// change where two steppers follow each other. `disabled`: every button
// off (a stepper whose switch above is off).
export function Stepper({ value, onChange, min, max, step, format, reset, label, disabled = false }) {
  const clamp = (n) => Math.round(Math.min(max, Math.max(min, n)) * 1000) / 1000;
  return (
    <span className="stepper" role={label ? "group" : undefined} aria-label={label}>
      <button type="button" className="uiBtn sm iconSq" aria-label={t("Smaller")}
        disabled={disabled || value <= min} onClick={() => onChange(clamp(value - step))}>−</button>
      <span className="stepperValue" aria-live="polite">{format ? format(value) : value}</span>
      <button type="button" className="uiBtn sm iconSq" aria-label={t("Larger")}
        disabled={disabled || value >= max} onClick={() => onChange(clamp(value + step))}>+</button>
      {reset != null ? <button type="button" className="uiBtn sm" disabled={disabled || value === reset}
        onClick={() => onChange(reset)}>{t("Reset")}</button> : null}
    </span>
  );
}

// A character budget (settings/charBudget.js: log-scaled, snapping to round
// numbers; the box next to it still accepts any exact value), compact: the
// chat popover's. Settings' rows read theirs in pages (BudgetSlider.jsx).
// The number box commits on blur/Enter, not per keystroke — the range clamp
// must not fight half-typed values (typing "20000" would snap to 100 at "2").
// The slider stays live; grabbing it blurs the box, committing any draft first.
// `label` names both controls.
export function CharSlider({ value, onChange, label }) {
  const [draft, setDraft] = React.useState(null); // non-null only while the box is being edited
  const commit = () => {
    if (draft == null) return;
    const next = charsOf(draft);
    if (next != null) onChange(next);
    setDraft(null);
  };
  return (
    <span className="setSlider">
      <input
        type="range" min="0" max={SLIDER_STEPS} step="1" className="setRange" aria-label={label}
        value={toSlider(value)}
        onChange={(event) => onChange(fromSlider(Number(event.target.value)))}
      />
      <input
        className="aiKeyInput setNum" type="number" min={CHARS_MIN} max={CHARS_MAX} step="1000"
        aria-label={label ? t("{label}, characters", { label }) : undefined}
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      />
    </span>
  );
}

// A budget in pages (charBudget.js pageCount: ~1800 characters a page),
// which makes an abstract character budget mean something.
export const approxPages = (chars) => { const n = pageCount(chars); return tn("≈ {n} page", "≈ {n} pages", n); };

// A tile's value: a string or a number, or a list of parts, strings and
// {text, tone}, a toned part coloured (tone "warn", "danger", "ok" or
// "muted": "2 warnings · 1 error" with the error count in --danger).
const partText = (part) => (part && typeof part === "object" ? part.text : part);
const valueText = (value) => [].concat(value ?? "").map(partText).join("");
function StatValue({ value }) {
  if (!Array.isArray(value)) return value;
  let at = 0;
  return value.map((part) => {
    const key = at;
    at += String(partText(part) ?? "").length + 1;
    return part && typeof part === "object"
      ? <span key={key} className={`setStatPart ${part.tone || ""}`.trim()}>{part.text}</span>
      : <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

// A tile that leads to what it sums up (`onClick`: the section, the list
// filtered) is a button, a quiet › in its corner at rest saying so, named
// by its label and value and `actionLabel` (what the click does). With
// `pressed` it is a filter instead, on or off (aria-pressed): a quiet ring
// in its corner while off (so it differs at rest from a tile that only
// reads), the ring filled with a check and the chosen look while on; its
// `tone` then colours its value, not its edge, which is the choice's
// alone (settings.css). Without `onClick` it is a plain reading. `setting` is its data-setting, which a
// search entry or a jump lands on (Usage's Shared allowance).
function StatFrame({ className, title, onClick, pressed, name, setting, children }) {
  if (!onClick) return <div className={className} title={title} data-setting={setting}>{children}</div>;
  const filter = pressed != null;
  return (
    <button type="button" className={`${className} setStatBtn${filter && pressed ? " on" : ""}`} title={title} data-setting={setting}
      aria-label={name} aria-pressed={filter ? !!pressed : undefined} onClick={onClick}>
      {children}
      {!filter ? <span className="setStatGo" aria-hidden="true"><ChevronRightIcon size={14} /></span>
        : <span className={`setStatGo mark${pressed ? " check" : ""}`} aria-hidden="true">{pressed ? <CheckIcon size={10} /> : null}</span>}
    </button>
  );
}
// A tile's accessible name, its words in the translator's order and
// punctuation: "Log: 2 warnings · 1 error. Show in the log".
const statName = (label, value, actionLabel) => {
  const name = t("{label}: {value}", { label, value });
  return actionLabel ? t("{name}. {action}", { name, action: actionLabel }) : name;
};

// Coverage tile: what it counts, the count, and how far along it is. A
// tile reads label → value → detail ("Accounts · 4", not "4 · Accounts").
export function Stat({ icon: Icon, label, value, total, title, onClick, pressed, actionLabel, "data-setting": setting }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  const tone = pct >= 100 ? "ok" : pct < 60 ? "warn" : "";
  return (
    <StatFrame className="setStat" title={title} onClick={onClick} pressed={pressed} setting={setting}
      name={statName(label, `${value} / ${total}`, actionLabel)}>
      <span className="setStatLabel"><Icon size={14} />{label}</span>
      <span className="setStatTop">
        <span className="setStatNum">{value}</span>
        <span className="setStatOf">/ {total}</span>
      </span>
      <span className="setStatBar"><i className={tone} style={{ width: `${Math.max(pct, 2)}%` }} /></span>
    </StatFrame>
  );
}

// A text-valued tile beside Stat's numeric ones: a version, an uptime, a
// pair of counts. `value` may be parts (StatValue). `tone` "warn" /
// "error" colours the frame. `hint` is the line under it, or a list of
// lines (the empty ones left out); `children` come last (the Usage pane's
// Shared tile's allowance meter). `onClick`, `pressed`, `actionLabel` and
// `data-setting` as Stat's.
export function StatText({ icon: Icon, label, value, hint, tone = "", title, onClick, pressed, actionLabel, children,
  "data-setting": setting }) {
  const lines = [].concat(hint || []).filter(Boolean);
  return (
    <StatFrame className={`setStat setStatText ${tone}`.trim()} title={title} onClick={onClick} pressed={pressed} setting={setting}
      name={statName(label, valueText(value), actionLabel)}>
      <span className="setStatLabel"><Icon size={14} />{label}</span>
      <span className="setStatTop"><span className="setStatNum"><StatValue value={value} /></span></span>
      {lines.length || children ? <span className="setStatDetail">
        {lines.map((line) => <span key={line} className="setStatHint">{line}</span>)}
        {children}
      </span> : null}
    </StatFrame>
  );
}

// A list or a section with nothing to show yet: its glyph and one
// sentence, centred where it stands alone (a popover, the search results);
// inside a section's card or a list's box it reads as a row: the glyph on
// the rows' icon line (S1), the words on their text line (S2; S1 with no
// glyph), a `.settingDesc` child as its hint line. `action` is a button at
// the line's end (Add…); a button among the words keeps its own width.
// `loading`: a placeholder for what is being read, which fades in only
// after a moment (.loadingHint, motion.css), so a quick answer never shows it.
export function Empty({ icon: Icon, loading = false, action = null, children }) {
  return (
    <div className={`setEmpty${loading ? " loadingHint" : ""}${Icon ? "" : " noIcon"}`}>
      {Icon ? <Icon size={20} /> : null}
      <span className="setEmptyText">{children}</span>
      {action ? <span className="setEmptyAction">{action}</span> : null}
    </div>
  );
}

// An instruction in a widget's quiet caption voice (what to do here, why a
// tray is empty: "Select a button to change it", "Nothing hidden"): the
// rows' hint look, one line, never a box. In a card it keeps the rows'
// inset. Anything else (a `title` saying more) goes on the paragraph.
export function Caption({ className = "", children, ...rest }) {
  return <p className={`setCaption settingDesc ${className}`.trim()} {...rest}>{children}</p>;
}

// The one line a pane, a form or a dialog says what went wrong or wants
// care: an error (--danger, role="alert", so a screen reader says it at
// once), a warning (--warn-text words, its glyph --warn) or a note (muted). It goes in the section the
// thing happened in, just above the actions it came from; a success is the
// status pill's (setStatus), never a line. A button may follow the words
// (Try again). `role` "status" makes a warning or a note that appears on
// its own (a plan that a sync turned to its grace period) heard too.
const NOTICE_TONES = { error: "aiKeysError", warn: "shareWarn", info: "" };
export function FormNotice({ tone = "error", role, className = "", children }) {
  return (
    <p className={["settingsPaneHint", NOTICE_TONES[tone], className].filter(Boolean).join(" ")}
      role={role ?? (tone === "error" ? "alert" : undefined)}>{children}</p>
  );
}

// A workspace's folder in the server's data directory (workspaces/<id>/),
// shown in its row's detail line so the files can be found on disk.
export function WorkspaceFolder({ id }) {
  return (
    <span className="wsFolder" title={t("Folder in the server's data directory")}>
      {`workspaces/${id}`}
    </span>
  );
}

// One person in a list of who has access or who is invited: their glyph in
// a round avatar, as the rail's account is (`active` fills it: you, an
// owner), the name with an optional tag, one line
// under it, and the row's controls at its end. Anything else (a data-*
// attribute a test or a list finds the row by) goes on the row. `tags`
// ([{label, tone}]) are several tags (you, admin); `initial` draws a letter
// in the glyph's place (an account, as the rail's card does); `sub` may be
// a list of lines (the empty ones left out); `below` hangs under the row,
// its full width (an account's personal workspaces, a job's progress). In
// a card it is a media row: its 32 px avatar on S1, its words on S2m.
export function PersonRow({ name, tag, tags, sub, icon: Icon, initial, active, below, children, ...rest }) {
  const lines = Array.isArray(sub) ? sub.filter(Boolean) : [sub];
  return (
    <div className="aiProvRow" {...rest}>
      <span className={`aiProvAvatar person${active ? " active" : ""}`}>{initial || <Icon size={16} />}</span>
      <span className="aiProvMeta">
        <span className="aiProvName">
          {name}
          {tag ? <span className="uiTag">{tag}</span> : null}
          {(tags || []).filter(Boolean).map(({ label, tone }) => <span key={label} className={`uiTag ${tone || ""}`.trim()}>{label}</span>)}
        </span>
        {lines.map((line, i) => <span key={i} className="aiProvDesc">{line}</span>)}
      </span>
      <span className="aiProvActions">{children}</span>
      {below}
    </div>
  );
}

// Notion-style people picker: a search box over the account directory with
// the matches listed beneath as selectable rows (avatar · name · admin tag).
// `accounts` is the directory (null while loading), `exclude` the usernames
// already in (members, the owner); `value` is the picked username and
// `onChange` receives it (or "" again when the text no longer names one).
// Typing filters; Enter picks the first match; ↑/↓ move the highlight.
// `compact` keeps the list closed until the box is focused or has text —
// for a popover, where an always-open list would crowd the rest.
// An empty directory is a hidden one (a share host lists no accounts, only
// the one named exactly): the typed name is then looked up as
// `GET /api/accounts?q=`.
export function AccountPicker({ accounts, exclude = [], value, onChange, placeholder, autoFocus, compact }) {
  const [query, setQuery] = React.useState(value || "");
  const [cursor, setCursor] = React.useState(0);
  const [focused, setFocused] = React.useState(false);
  const [found, setFound] = React.useState([]);
  const hidden = Array.isArray(accounts) && accounts.length === 0;
  const typed = query.trim();
  React.useEffect(() => {
    if (!hidden || !typed) { setFound([]); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      apiJson(`${API}/accounts?q=${encodeURIComponent(typed)}`)
        .then((d) => { if (live) setFound(d.accounts || []); })
        .catch(() => { if (live) setFound([]); });
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [hidden, typed]);
  const directory = hidden ? found : accounts;
  const skip = new Set(exclude);
  const q = query.trim().toLowerCase();
  const matches = (directory || []).filter((a) => !skip.has(a.username) && (!q || a.username.toLowerCase().includes(q)));
  const shown = matches.slice(0, 8);
  const open = !compact || focused || !!q;
  // a looked-up name arrives after the typing: spelled exactly, it is picked
  React.useEffect(() => {
    const exact = hidden && found.find((a) => a.username === typed && !skip.has(a.username));
    if (exact && exact.username !== value) onChange(exact.username);
  }, [found]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(name) {
    setQuery(name);
    onChange(name);
    setCursor(0);
  }
  function type(text) {
    setQuery(text);
    setCursor(0);
    // the text may spell an account exactly — that counts as picking it
    const exact = matches.find((a) => a.username === text.trim());
    onChange(exact ? exact.username : "");
  }
  function onKeyDown(event) {
    if (composing(event)) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setCursor((c) => Math.min(c + 1, shown.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (event.key === "Enter" && shown[cursor] && shown[cursor].username !== value) { event.preventDefault(); pick(shown[cursor].username); }
  }

  return (
    <span className="setPick">
      <input
        className="aiKeyInput" type="text" spellCheck={false} autoComplete="off" autoCapitalize="none" autoCorrect="off" autoFocus={autoFocus}
        placeholder={placeholder || t("Search accounts…")} value={query}
        onChange={(event) => type(event.target.value)}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 120)} // let a click on a row land first
        aria-label={placeholder || t("Search accounts")}
      />
      {open ? (
        <span className="setPickList" role="listbox">
          {accounts == null ? <span className="setPickEmpty">{t("Loading accounts…")}</span> : null}
          {accounts != null && !shown.length ? (
            <span className="setPickEmpty">{q ? t("No account matches \"{query}\"", { query: query.trim() }) : hidden ? t("Type an exact username") : t("No other accounts")}</span>
          ) : null}
          {shown.map((a, i) => (
            <button
              key={a.username} type="button" role="option" aria-selected={a.username === value}
              className={`setPickItem ${a.username === value ? "picked" : ""} ${i === cursor ? "cursor" : ""}`}
              onMouseDown={(event) => event.preventDefault()} // keep the box focused
              onClick={() => pick(a.username)}
              onMouseEnter={() => setCursor(i)}
            >
              <span className="setPickAvatar">{a.is_admin ? <ShieldIcon size={14} /> : <UserIcon size={14} />}</span>
              <span className="setPickName">{a.username}</span>
              {a.is_admin ? <span className="uiTag admin">{t("admin")}</span> : null}
              {a.username === value ? <CheckIcon size={14} className="setPickCheck" /> : null}
            </button>
          ))}
          {matches.length > shown.length ? (
            <span className="setPickEmpty">{t("{n} more — keep typing", { n: matches.length - shown.length })}</span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

// Cloud-drive-style storage meter: thin bar + "used of total" caption.
// quotaMb 0/undefined = unlimited → caption only, no bar (no denominator).
// barOnly renders just the bar (the rail's account card and the Library
// card put the numbers beside it). Shared by the Users pane, the Library
// and the workspace manager; the account popover draws StorageRing.
export function QuotaMeter({ usedBytes, quotaMb, barOnly }) {
  if (usedBytes == null) return null;
  const quotaBytes = (quotaMb || 0) * 1024 * 1024;
  const pct = quotaBytes ? Math.min(100, (usedBytes / quotaBytes) * 100) : 0;
  const state = pct >= 95 ? " full" : pct >= 80 ? " warn" : "";
  return (
    <span className="quotaMeter">
      {quotaBytes ? (
        <span className="quotaBar">
          <span className={`quotaBarFill${state}`} style={{ width: `${usedBytes ? Math.max(pct, 2) : 0}%` }} />
        </span>
      ) : null}
      {barOnly ? null : (
        <span className="settingDesc">
          {quotaBytes
            ? t("{used} of {quota}", { used: fmtBytes(usedBytes), quota: fmtBytes(quotaBytes) })
            : t("{used} used", { used: fmtBytes(usedBytes) })}
        </span>
      )}
    </span>
  );
}

// The account at the top of the Settings rail, where every app puts it:
// avatar initial, name, "Account · 4 KB used" and the storage bar (with a
// quota). It opens the account pane, whose name (`label`) is its accessible
// name; `dot` is that pane's notice dot.
export function NavAccountCard({ name, usedBytes, quotaMb, label, active, dot, onClick, onIntent }) {
  return (
    <button type="button" className={`setNavAccount${active ? " active" : ""}`} aria-label={label}
      aria-current={active ? "page" : undefined} onClick={onClick} onPointerEnter={onIntent} onFocus={onIntent}>
      <span className="setNavAvatar" aria-hidden="true">{(name || "?").slice(0, 1).toUpperCase()}</span>
      <span className="setNavAccountText">
        <span className="setNavAccountName"><span>{name}</span>{dot}</span>
        <span className="settingDesc">{usedBytes != null ? t("Account · {used} used", { used: fmtBytes(usedBytes) }) : t("Account")}</span>
        <QuotaMeter usedBytes={usedBytes} quotaMb={quotaMb} barOnly />
      </span>
    </button>
  );
}

// Percentage-only variant of QuotaMeter. It deliberately shares the exact
// quotaMeter/quotaBar markup and warning thresholds so provider allowance and
// storage quota read as the same kind of capacity indicator.
export function PercentMeter({ percent, barOnly, caption = "" }) {
  const value = Number(percent);
  if (!Number.isFinite(value)) return null;
  const pct = Math.max(0, Math.min(100, value));
  const state = pct >= 95 ? " full" : pct >= 80 ? " warn" : "";
  return (
    <span className="quotaMeter">
      <span className="quotaBar">
        <span className={`quotaBarFill${state}`} style={{ width: `${pct ? Math.max(pct, 2) : 0}%` }} />
      </span>
      {barOnly ? null : <span className="settingDesc">{caption || t("{pct}% used", { pct: Math.round(pct) })}</span>}
    </span>
  );
}

// One capacity ring in the account popover's user row (shared/ui/UsageRing,
// the chat's context ring): small, its label, "used of total" and the
// percentage in the hover tooltip and the hidden text. `fraction` null = no
// limit: the bare track.
export function RingMeter({ fraction, label, value, title }) {
  const pct = fraction == null ? "" : ` (${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%)`;
  return (
    <span className="ringMeter" title={`${label}: ${value}${pct}\n${title}`}>
      <UsageRing fraction={fraction} size={18} />
      <span className="srOnly">{`${label}: ${value}${pct}`}</span>
    </span>
  );
}

// The account's storage against its quota, as a RingMeter.
export function StorageRing({ usedBytes, quotaMb }) {
  if (usedBytes == null) return null;
  const quotaBytes = (quotaMb || 0) * 1024 * 1024;
  return <RingMeter fraction={quotaBytes ? usedBytes / quotaBytes : null} label={t("Storage")}
    title={t("Storage used by your uploaded PDFs and images")}
    value={quotaBytes ? t("{used} of {quota}", { used: fmtBytes(usedBytes), quota: fmtBytes(quotaBytes) })
      : t("{used} · no quota", { used: fmtBytes(usedBytes) })} />;
}
