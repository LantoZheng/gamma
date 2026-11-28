// A bar configured on a live miniature of itself (docs/dev/settings.md
// "Bars: order and modes"): Settings → Toolbars › Top bar and › Viewer
// tools, one widget over a defineBar bar (shared/model/barLayout.js).
//
// What it draws, in one card under the section's header (its action Reset,
// whose pill offers Undo):
// - a Preview choice: the top bar's One pane, Side by side and Phone; the
//   strip's per viewer (`previews`, documents/viewers.js);
// - the miniature: the fixed chrome muted and out of reach (Home, Back, the
//   tabs and Account; the viewer's page; the phone's view tabs and More),
//   and the bar's items as chips in the layout's order, an auto item
//   dashed with a dot. Side by side, the items placed in the panes stand at
//   the end of each pane's strip (the second pane's a mirror, as App's
//   stand-ins are). A strip tool the previewed viewer lacks is faded;
// - under it, one muted line: how a chip moves, and what a dashed or a
//   faded chip means while one is drawn;
// - the tray: the hidden items, the menu they are rows of; on the phone,
//   More, which also keeps apart what the phone's bar has no room for;
// - the card of the selected chip (the bar's first until another is
//   picked), unframed under a hairline, as the rest of the one card:
//   its icon, label and hint, Show (its modes in its own words), While
//   side by side (an item with places), each in the bar's one order
//   (bar.modesOf, bar.placesOf) so a choice keeps its spot from chip to
//   chip, Position ("2 of 7" and a button a place each way), where a
//   hidden one goes and the caller's notes (the phone's More, where a tool
//   applies), and the caller's `extra`.
//
// Each zone (the bar, the panes, the tray, More's own) is a listbox of its
// chips, one tab stop each: the arrow keys, Home and End walk it, and the
// focus selects (so a search or a Customize… jump onto a chip's
// data-setting, its label, opens its card). A chip drags (useDragOrder with
// zones, "hold": a mouse past 6 px, a finger or pen held): along its zone
// to reorder, to the panes or back to change its place, into the tray to
// hide it and out to show it (bar.drop). A zone that does not take the chip
// (the panes for the sync pill, a phone's bar for what it has no room for)
// draws no bar and is marked refused. Every edit, a drop or the card's, is
// said in a polite live region ("Search: In each pane, 1 of 3"). `filter`
// leaves out what does not apply to this account (the Inbox without one):
// it keeps its place in the order.
import React from "react";
import { createPortal } from "react-dom";
import { Section, Segmented } from "./SettingsKit";
import { Caption } from "./SettingsPaneKit";
import { useDragOrder } from "../shared/ui/useDragOrder.js";
import { stepIndex } from "../shared/ui/listKeys.js";
import {
  ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, ExportIcon, EyeOffIcon, FileTextIcon, HomeIcon, InfoIcon,
  MenuIcon, MessageSquareIcon, MoreIcon, PaperclipIcon, SparklesIcon, TrashIcon, UserIcon,
} from "../shared/ui/Icons";
import { T, t } from "../shared/i18n/i18n.js";
import "./barConfigurator.css";

const everyItem = () => true;
const noFade = () => "";
// The dialog's phone layout (SettingsDialog.jsx): there the top bar opens
// on its Phone preview, the bar the person uses.
const PHONE_LAYOUT = "(max-width: 620px)";
const onPhone = () => !!globalThis.matchMedia?.(PHONE_LAYOUT).matches;

const TOPBAR_PREVIEWS = [["one", T("One pane")], ["split", T("Side by side")], ["phone", T("Phone")]];
// Each zone's name: its listbox's, the tray's caption, the live region's.
const ZONE_WORDS = {
  topbar: { bar: T("On the top bar"), pane: T("In each pane"), menu: T("In the account menu") },
  phone: { bar: T("On the bottom bar"), menu: T("In More"), more: T("Always in More") },
  strip: { bar: T("On the strip"), menu: T("In the ⋯ menu") },
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// A drop area a little larger than what it draws, so a pointer just off
// the miniature still lands; not over a neighbour it touches (the top bar
// over the panes under it, side by side).
const around = (el, { x = 8, top = 8, bottom = 8 } = {}) => {
  const r = el?.getBoundingClientRect();
  return r ? { left: r.left - x, right: r.right + x, top: r.top - top, bottom: r.bottom + bottom } : null;
};

// Chrome that is always there: drawn muted, out of the focus order.
function Fixed({ icon: Icon, className = "" }) {
  return <span className={`barFixed ${className}`} title={t("Always here")} aria-hidden="true"><Icon size={14} /></span>;
}

// A sketch of a page's text: a few lines of different lengths.
function Sketch({ lines = 3, className = "" }) {
  return (
    <span className={`barSketch ${className}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => <span key={i} className="barSketchLine" />)}
    </span>
  );
}

// `frame` "topbar" (previews One pane, Side by side, Phone) or "strip"
// (`previews` [[id, word]], `fade(item, preview)` the words why a tool is
// faded there, "" where it applies). `glyph(item)` a chip's own drawing
// (the strip's zoom trio, its highlighters), else its icon from `icons`.
// `note(item, preview)` lines for the card, `extra(item)` controls for it.
// `setStatus(msg, action)` the app's pill, for Reset's Undo (`resetSaid`).
export function BarConfigurator({
  frame = "topbar", bar, value, onChange, setStatus, title, scope, prefs, resetTitle, resetSaid,
  icons, glyph, filter = everyItem, previews, fade = noFade, note, extra,
}) {
  const strip = frame === "strip";
  const layout = bar.read(value);
  const items = layout.order.map(bar.item).filter(filter);
  const choices = strip ? previews : TOPBAR_PREVIEWS;
  const [preview, setPreview] = React.useState(() => (!strip && onPhone() ? "phone" : choices[0][0]));
  const phone = !strip && preview === "phone";
  const where = strip ? {} : { split: preview === "split", phone };
  const words = strip ? ZONE_WORDS.strip : phone ? ZONE_WORDS.phone : ZONE_WORDS.topbar;
  // "more" before the menu: it is drawn inside the tray, the menu's area
  const zoneIds = preview === "split" ? ["bar", "pane", "menu"] : phone ? ["bar", "more", "menu"] : ["bar", "menu"];
  const [selected, setSelected] = React.useState(null);
  const [said, setSaid] = React.useState("");
  const zoneOf = (id) => bar.zoneOf(layout, id, where);
  const inZone = (z) => items.filter((x) => zoneOf(x.id) === z);
  // the picked chip, else the bar's first, so the card always shows one
  const sel = items.find((x) => x.id === selected) || inZone("bar")[0] || items[0] || null;
  const faded = (x) => (strip ? fade(x, preview) : "");
  const axisOf = (z) => (strip && z === "bar" ? "y" : "x");
  // the zones' listboxes, and the drop areas around them (the whole bar's
  // row, both panes' strips, the tray, More's own group in it)
  const lists = { bar: React.useRef(null), pane: React.useRef(null), menu: React.useRef(null), more: React.useRef(null) };
  const areas = { bar: React.useRef(null), pane: React.useRef(null), menu: React.useRef(null), more: React.useRef(null) };
  const rootRef = React.useRef(null);
  const refocus = React.useRef(null); // a dropped chip, which takes the focus back once it renders in its zone

  // An edit, said: where the item now stands, and its place there.
  const apply = (next, id) => {
    if (same(next, layout)) return false;
    onChange(next);
    const z = bar.zoneOf(next, id, where);
    const list = next.order.filter((x) => filter(bar.item(x)) && bar.zoneOf(next, x, where) === z);
    setSaid(t("{label}: {where}, {n} of {count}", { label: t(bar.item(id).label), where: t(words[z]), n: list.indexOf(id) + 1, count: list.length }));
    return true;
  };
  const drop = (id, to, zone) => {
    setSelected(id);
    if (apply(bar.drop(layout, id, zone, to, { ...where, isVisible: filter }), id)) refocus.current = id;
  };
  const { sourceProps, drag } = useDragOrder({
    containerRef: lists.bar, start: "hold", onMove: drop, onStatus: setSaid,
    zones: zoneIds.map((z) => ({
      id: z, ref: lists[z], axis: axisOf(z), wrap: z === "menu" || z === "more",
      accepts: (id) => bar.accepts(id, z, where),
      bounds: () => around(areas[z].current || lists[z].current, { bottom: z === "bar" && where.split ? 0 : 8, top: z === "pane" || z === "more" ? 0 : 8 }),
    })),
  });
  React.useEffect(() => {
    const id = refocus.current;
    if (!id) return;
    refocus.current = null;
    rootRef.current?.querySelector(`.barChip[data-order-id="${id}"]`)?.focus({ preventScroll: true });
  });
  const reset = () => {
    const before = layout;
    onChange(bar.DEFAULT);
    setSaid(resetSaid);
    setStatus?.(resetSaid, { label: t("Undo"), run: () => onChange(before) });
  };

  // The arrow keys, Home and End walk a zone's chips; the focus selects.
  const roam = (e, z) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.getAttribute("role") !== "option") return;
    const flip = axisOf(z) === "x" ? { ArrowUp: "ArrowLeft", ArrowDown: "ArrowRight" } : { ArrowLeft: "ArrowUp", ArrowRight: "ArrowDown" };
    const chips = [...e.currentTarget.querySelectorAll('[role="option"]')];
    const to = stepIndex(flip[e.key] || e.key, chips.indexOf(e.target), chips.length, { axis: axisOf(z) });
    if (to == null) return;
    e.preventDefault();
    chips[to].focus();
  };

  const chip = (x, z, wide) => {
    const label = t(x.label);
    const Icon = icons[x.id];
    const mode = layout.modes[x.id];
    const off = faded(x);
    const list = inZone(z);
    const stop = sel?.id === x.id || (!list.includes(sel) && list[0] === x);
    const auto = mode === "auto" ? t(bar.modeTip(x, "auto")) : "";
    return (
      <button key={x.id} type="button" role="option" aria-selected={sel?.id === x.id} tabIndex={stop ? 0 : -1}
        data-order-id={x.id} data-setting={label} title={[label, auto, off].filter(Boolean).join(" — ")}
        aria-label={[label, mode === "auto" ? t(bar.modeLabel(x, mode)) : "", off].filter(Boolean).join(", ")}
        className={`barChip${wide ? " wide" : ""}${auto ? " auto" : ""}${off ? " faded" : ""}${drag?.id === x.id ? " lifted" : ""}`}
        onClick={() => setSelected(x.id)}
        onFocus={(e) => { e.currentTarget.tabIndex = 0; setSelected(x.id); }}
        {...sourceProps(x.id)}>
        <span className="barChipFace">{glyph?.(x) || (Icon ? <Icon size={14} /> : null)}</span>
        {wide ? <span className="barChipLabel">{label}</span> : null}
      </button>
    );
  };
  const zone = (z, { wide = false, empty = null, className = "" } = {}) => {
    const list = inZone(z);
    return (
      <div ref={lists[z]} role="listbox" aria-label={t(words[z])} aria-orientation={axisOf(z) === "y" ? "vertical" : "horizontal"}
        className={`barZone ${className}`} data-zone={z} onKeyDown={(e) => roam(e, z)}>
        {list.map((x) => chip(x, z, wide))}
        {!list.length && empty ? <span className="barZoneEmpty">{empty}</span> : null}
        {drag?.zone === z && drag.bar ? <span className="dropBar" style={drag.bar} aria-hidden="true" /> : null}
      </div>
    );
  };
  // The second pane's stand-ins: the same chips, not a control.
  const mirror = (z) => (
    <span className="barZone mirror" aria-hidden="true">
      {inZone(z).map((x) => {
        const Icon = icons[x.id];
        return <span key={x.id} className="barChip">{Icon ? <Icon size={14} /> : null}</span>;
      })}
    </span>
  );
  // A zone a drop would land in is ringed; one that would not take the
  // dragged chip is marked refused.
  const dropping = (z) => (drag?.zone === z ? " dropping" : drag?.refused === z ? " refused" : "");

  let stage;
  if (strip) {
    const moreShown = inZone("menu").some((x) => !faded(x));
    stage = (
      // the whole viewer is the strip's drop area: the strip itself is narrow
      <div className="barWin viewer" ref={areas.bar}>
        <div className={`barMiniStrip${dropping("bar")}`}>
          {zone("bar", { empty: t("Drop a tool here") })}
          {moreShown ? <span className="barFixed" title={t("More tools")} aria-hidden="true"><MoreIcon size={14} /></span> : null}
        </div>
        <span className="barMiniSheet" aria-hidden="true"><Sketch lines={6} /></span>
      </div>
    );
  } else if (phone) {
    stage = (
      <div className="barWin phone">
        <div className="barWinBody tall"><Sketch lines={4} /></div>
        <div className={`barMini phoneBar${dropping("bar")}`} ref={areas.bar}>
          <span className="barMiniViews" aria-hidden="true">
            <Fixed icon={HomeIcon} /><Fixed icon={FileTextIcon} /><Fixed icon={SparklesIcon} />
          </span>
          {zone("bar", { empty: t("Drop a button here") })}
          <Fixed icon={MenuIcon} className="more" />
        </div>
      </div>
    );
  } else {
    const split = preview === "split";
    stage = (
      <div className="barWin">
        <div className={`barMini top${dropping("bar")}`} ref={areas.bar}>
          <Fixed icon={HomeIcon} /><Fixed icon={ArrowLeftIcon} className="back" />
          <span className="barMiniTabs" aria-hidden="true">
            {split ? null : <><span className="barMiniTab on" /><span className="barMiniTab" /></>}
          </span>
          {zone("bar", { empty: t("Drop a button here") })}
          <Fixed icon={UserIcon} className="avatar" />
        </div>
        {split ? (
          <div className={`barMiniPanes${dropping("pane")}`} ref={areas.pane}>
            <div className="barMiniPane">
              <div className="barMiniPaneBar">
                <span className="barMiniTabs" aria-hidden="true"><span className="barMiniTab on" /></span>
                {zone("pane", { empty: t("Drop a page's button here") })}
              </div>
              <div className="barWinBody"><Sketch /></div>
            </div>
            <div className="barMiniPane" aria-hidden="true">
              <div className="barMiniPaneBar">
                <span className="barMiniTabs"><span className="barMiniTab" /></span>
                {mirror("pane")}
              </div>
              <div className="barWinBody"><Sketch /></div>
            </div>
          </div>
        ) : <div className="barWinBody"><Sketch lines={2} /></div>}
      </div>
    );
  }
  // The line under the miniature: how a chip moves, then a key to the
  // dashed chips (auto) and the faded ones (not in the previewed viewer)
  // while any is drawn.
  const autoDrawn = items.some((x) => layout.modes[x.id] === "auto");
  const fadedOne = items.find((x) => faded(x));
  const FadedIcon = fadedOne ? icons[fadedOne.id] : null;
  const legend = (
    <Caption className="barLegend">
      <span>{strip ? t("Drag a tool to move or hide it") : t("Drag a button to move or hide it")}</span>
      {autoDrawn ? (
        <span className="barLegendItem"><span className="barChip auto barLegendChip" aria-hidden="true" />{t("Shows only when it has something to show")}</span>
      ) : null}
      {fadedOne ? (
        <span className="barLegendItem">
          <span className="barChip faded barLegendChip" aria-hidden="true"><span className="barChipFace">{FadedIcon ? <FadedIcon size={10} /> : null}</span></span>
          {faded(fadedOne)}
        </span>
      ) : null}
    </Caption>
  );
  // The tray: the menu the hidden items are rows of. On the phone it is
  // More, headed with More's glyph, and keeps apart the shown items the
  // phone's bar has no room for.
  const kept = phone ? inZone("more") : [];
  const TrayIcon = phone ? MenuIcon : EyeOffIcon;
  const tray = (
    <div className={`barTray${dropping("menu")}`} ref={areas.menu}>
      <span className="barTrayHead"><TrayIcon size={14} />{t(words.menu)}</span>
      {zone("menu", { wide: true, empty: strip ? t("Nothing hidden. Drag a tool here to hide it.") : t("Nothing hidden. Drag a button here to hide it.") })}
      {kept.length ? (
        <div className={`barTrayGroup${dropping("more")}`} ref={areas.more}>
          <span className="barTraySub">{t("Always in More: a phone's bar has no room for these")}</span>
          {zone("more", { wide: true })}
        </div>
      ) : null}
    </div>
  );
  const dragged = drag ? bar.item(drag.id) : null;
  const Ghost = dragged ? icons[dragged.id] : null;
  return (
    <Section title={title} scope={scope} prefs={prefs} plain
      action={(
        <button type="button" className="uiBtn sm" disabled={bar.isDefault(layout)} title={resetTitle} onClick={reset}>
          {t("Reset")}
        </button>
      )}>
      {/* the plain section's card, named by its title as the kit's cards are */}
      <div className="barCfg" data-frame={frame} ref={rootRef} role="group" aria-label={title}>
        <div className="barCfgHead" role="group" aria-label={t("Preview")}>
          <span className="barCfgHeadLabel" aria-hidden="true">{t("Preview")}</span>
          <Segmented value={preview} onChange={setPreview} options={choices.map(([id, word]) => [id, word])} />
        </div>
        {/* the miniature with its line; then the tray and the card, under
            it or, for the strip, beside it */}
        <div className="barCfgBody">
          <div className="barCfgStage">{stage}{legend}</div>
          <div className="barCfgSide">
            {tray}
            {sel ? (
              <BarCard bar={bar} layout={layout} item={sel} icons={icons} strip={strip}
                zone={zoneOf(sel.id)} zoneList={inZone(zoneOf(sel.id))}
                notes={note?.(sel, preview)} extra={extra?.(sel)}
                onMode={(m) => apply(bar.setMode(layout, sel.id, m), sel.id)}
                onPlace={(p) => apply(bar.setPlace(layout, sel.id, p), sel.id)}
                onMove={(to) => apply(bar.drop(layout, sel.id, zoneOf(sel.id), to, { ...where, isVisible: filter }), sel.id)} />
            ) : null}
          </div>
        </div>
        <span className="srOnly" aria-live="polite">{said}</span>
      </div>
      {dragged ? createPortal(
        <div className="dragGhost barGhost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {Ghost ? <Ghost size={14} /> : null}{t(dragged.label)}
        </div>,
        document.body,
      ) : null}
    </Section>
  );
}

// A card's Position row: where an item stands in its zone or group ("2 of
// 7") and a button that moves it a place each way (along a row, or up and
// down a column: `vertical`), for the keyboard and for a reader who would
// rather click than drag. `label` the item's name (the buttons'), `at` its
// index among `count`, `onStep(-1 | 1)`. Its label and readout are the
// card's own (.barCardRow), so it reads as the Show row above it, never as
// a pager to the next item. The press that reaches an end turns its own
// button off, so the focus goes to the other one and never drops out of
// the dialog.
export function PositionRow({ label, at, count, vertical = false, onStep }) {
  const id = React.useId();
  const back = React.useRef(null);
  const on = React.useRef(null);
  const pressed = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    const a = document.activeElement;
    if (a && a !== document.body && !a.disabled) return;
    (back.current?.disabled ? on.current : back.current)?.focus();
  });
  const [Back, On] = vertical ? [ArrowUpIcon, ArrowDownIcon] : [ArrowLeftIcon, ArrowRightIcon];
  const backWord = vertical ? t("Move {label} up", { label }) : t("Move {label} earlier", { label });
  const onWord = vertical ? t("Move {label} down", { label }) : t("Move {label} later", { label });
  const step = (by) => () => { pressed.current = true; onStep(by); };
  return (
    <div className="barCardRow" role="group" aria-labelledby={id}>
      <span className="barCardLabel" id={id}>{t("Position")}</span>
      <span className="barMoves">
        {at >= 0 ? <span className="barMovesAt">{t("{n} of {max}", { n: at + 1, max: count })}</span> : null}
        <button ref={back} type="button" className="uiBtn sm iconSq" disabled={at <= 0} title={backWord} aria-label={backWord} onClick={step(-1)}>
          <Back size={16} />
        </button>
        <button ref={on} type="button" className="uiBtn sm iconSq" disabled={at < 0 || at >= count - 1} title={onWord} aria-label={onWord}
          onClick={step(1)}>
          <On size={16} />
        </button>
      </span>
    </div>
  );
}

// The selected chip's card: what it is and every edit a drag makes, for the
// keyboard and for a reader who would rather click. `zoneList` the items of
// its zone, in order (Position steps within it).
function BarCard({ bar, layout, item, icons, strip, zone, zoneList, notes, extra, onMode, onPlace, onMove }) {
  const showId = React.useId();
  const placeId = React.useId();
  const label = t(item.label);
  const Icon = icons[item.id];
  const mode = layout.modes[item.id];
  const at = zoneList.indexOf(item);
  const places = bar.placesOf(item);
  return (
    <div className="barCard" data-zone={zone}>
      <div className="barCardHead">
        <span className="barCardIcon">{Icon ? <Icon size={16} /> : null}</span>
        <span className="barCardText">
          <span className="barCardTitle">{label}</span>
          <span className="settingDesc">{t(item.hint)}</span>
        </span>
      </div>
      <div className="barCardRow" role="group" aria-labelledby={showId}>
        <span className="barCardLabel" id={showId}>{t("Show")}</span>
        <Segmented value={mode} onChange={onMode} options={bar.modesOf(item).map((m) => [m, bar.modeLabel(item, m), null, bar.modeTip(item, m)])} />
      </div>
      {places ? (
        <div className="barCardRow" role="group" aria-labelledby={placeId}>
          <span className="barCardLabel" id={placeId}>{t("While side by side")}</span>
          <Segmented value={layout.places[item.id]} disabled={mode === "hidden"} onChange={onPlace}
            options={places.map((p) => [p, bar.placeLabel(p), null, bar.placeTip(p)])} />
        </div>
      ) : null}
      <PositionRow label={label} at={at} count={zoneList.length} vertical={strip} onStep={(by) => onMove(by < 0 ? at - 1 : at + 2)} />
      <ul className="barCardNotes">
        <li><EyeOffIcon size={14} /><span>{t(bar.modeTip(item, "hidden"))}</span></li>
        {notes}
      </ul>
      {extra ? <div className="barCardExtra">{extra}</div> : null}
    </div>
  );
}

// A line of the card's notes, with its glyph (`icon`).
export function BarNote({ icon: Icon, children }) {
  return <li><Icon size={14} /><span>{children}</span></li>;
}

// Toolbars › Page header: the buttons beside a page's title, drawn as
// they stand (Comments, Document, Info, Export, Delete), the fixed ones
// muted; the Export button the section's switch turns on and off at full
// strength, and a dashed gap where it would be while off. A picture only,
// no chip a press would seem to reach: the switch under it is the control.
// In its card a media block (`setMedia`), across the card as the page's
// own header runs the page's width.
export function PageHeaderPreview({ exportOn }) {
  return (
    <div className="barWin pageHead setMedia" aria-hidden="true">
      <div className="barMiniHead">
        <span className="barMiniTitle">{t("Patterns in nature")}</span>
        <span className="barMiniHeadBtns">
          <Fixed icon={MessageSquareIcon} /><Fixed icon={PaperclipIcon} /><Fixed icon={InfoIcon} />
          <span className={`barFixed barExport${exportOn ? "" : " gone"}`}>{exportOn ? <ExportIcon size={14} /> : null}</span>
          <Fixed icon={TrashIcon} />
        </span>
      </div>
      <div className="barWinBody"><Sketch lines={2} /></div>
    </div>
  );
}

// A chip that stands for several buttons the bar keeps together (the
// strip's Zoom: zoom out, zoom in and fit), drawn as they stand.
export function GlyphStack({ icons }) {
  return <span className="barStack">{icons.map((Icon, i) => <Icon key={i} size={14} />)}</span>;
}
