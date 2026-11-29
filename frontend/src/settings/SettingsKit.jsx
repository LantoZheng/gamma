// The building blocks every settings pane is composed from — and nothing
// else: Section › Row/Toggle for the panes themselves, SubDialog ›
// Step/Field/DialogButtons for the editor dialogs they open, plus the
// small shared controls (Segmented, PictureChoices/IconChoices, CharSlider,
// PasswordInput, CopyField, PersonRow, Empty, FormNotice,
// RingMeter/StorageRing), which the app's other dialogs use too.
// New settings UI should reuse these; bespoke classes are for layout only.
// This file is in the startup chunk; what only the panes use is in
// SettingsPaneKit.jsx (PaneHead, NavAccountCard, Stat/StatText, Stepper,
// UnitInput, …) and the bigger widgets are modules of their own, so they
// ship with the lazy Settings chunk: ScrollBox (and FilterField),
// Timeline, SearchSelect, LogBox, PaneIndex, AccountPicker (the share
// popover's too), and the Keyboard pane's KeyBinding (ShortcutBrowser.jsx).
import React from "react";
import { copyText, fmtBytes } from "../shared/lib/utils";
import { AlertCircleIcon, CheckIcon, CloudIcon, CopyIcon, EyeIcon, EyeOffIcon, MonitorIcon, RefreshIcon, UserIcon, XIcon } from "../shared/ui/Icons";
import { UsageRing } from "../shared/ui/UsageRing.jsx";
import { useInMenu } from "../shared/ui/Menus";
import { backdropPress } from "../shared/ui/press.js";
import { BROWSER_TAG, profileSyncState, spinningTag } from "./syncState.js";
import { CHARS_MAX, CHARS_MIN, SLIDER_STEPS, charsOf, fromSlider, pageCount, toSlider } from "./charBudget.js";
import { t, tn } from "../shared/i18n/i18n.js";
import { DialogOverlay } from "../shared/ui/Surfaces";
import { Chevron, Collapse, IconSwap, useSlidingPill } from "../shared/ui/MotionWidgets";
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

// `scope` tags where the section's settings live: "account" (they follow
// the signed-in account, app/prefDefs.js) or "browser" (this device only).
// An account section also names the preferences it holds (`prefs`, from
// settings/sectionPrefs.js), and its tag reads their live sync state from
// SettingsSyncContext ({local, cloud, refresh}, provided by the dialog;
// settings/syncState.js). Every section of preferences says where they
// live: "account" (a person, a cloud once synced with Gamma Cloud) or
// "browser" (a monitor), and in their place what is happening to them —
// saving, not saved, not synced. The sentence is its hover title and
// accessible name; `data-scope` and `data-sync` say the same for tests.
export const SettingsSyncContext = React.createContext(null);

const SYNC_ICONS = { monitor: MonitorIcon, account: UserIcon, cloud: CloudIcon, refresh: RefreshIcon, alert: AlertCircleIcon };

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
// `chip`: what the section's chip in the pane's index says beside its
// title ({count, tone, title, short}: Server's Log, its errors in red),
// written on the header for the index to read (PaneIndex.jsx).
// `fold` ({open, onToggle, disabled, still}): a section that folds (the
// Keyboard pane's groups): its title, with its `tag`, is the button that
// folds it, the line's width, the chevron at its end; its card unfolds
// under it (Collapse, `still` at once), and header and card stand in one
// column whose gap folds with the card. `disabled` shows it open, the
// button inert (a narrowed list).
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
export function Section({ title, tag, scope, prefs, action, guide, tone, chip, fold, plain = false, density, children }) {
  const danger = tone === "danger";
  const card = React.useContext(SectionLookContext) === "card";
  const id = React.useId();
  const bodyId = React.useId();
  const named = !!(title || tag);
  const shown = !fold || fold.open || fold.disabled;
  const head = !title && !tag && !scope && !action ? null : (
    <div className={`setSection${card ? " card" : ""}${danger ? " danger" : ""}`} data-setting={title}
      data-index-count={chip?.count ?? undefined} data-index-tone={chip?.tone || undefined}
      data-index-title={chip?.title || undefined} data-index-short={chip?.short || undefined}>
      {named ? (
        <h3 className="setSectionLabel" id={id}>
          {fold ? (
            <button type="button" className="setFoldBtn" aria-expanded={shown} aria-controls={bodyId} disabled={fold.disabled}
              onClick={fold.onToggle}>{title}{tag}<Chevron open={shown} dir="right" /></button>
          ) : <>{title}{tag}</>}
        </h3>
      ) : <span className="setSectionLabel" />}
      {card ? null : <span className="setSectionRule" />}
      {scope ? <ScopeTag scope={scope} prefs={prefs} /> : null}
      {action}
    </div>
  );
  const rows = !card ? (danger ? <div className="setDangerBox">{children}</div> : children)
    : plain || !React.Children.toArray(children).length ? children
      : <div className={`setGroup${danger ? " danger" : ""}${density ? ` ${density}` : ""}`}
        {...(head && named && !fold ? { role: "group", "aria-labelledby": id } : {})}>{children}</div>;
  const body = fold ? (
    <div className="setFold" role="group" aria-labelledby={id}>
      {head}
      <Collapse open={shown} still={fold.still} id={bodyId}>{rows}</Collapse>
    </div>
  ) : <>{head}{rows}</>;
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
