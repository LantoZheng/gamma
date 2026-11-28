// Settings → Toolbars › Text highlighters (docs/dev/settings.md "Text
// highlighters"; shared/model/markStyle.js): the account's highlighters in
// the card the bar configurators above it draw (BarConfigurator's .barCfg,
// one grammar for the three): the tiles On the strip (up to four) at its
// top, a line on how they count, the Hidden highlighters (the rows of a
// highlighter's menu) as its dashed tray, and the selected tile's editor
// under a hairline, always shown (the first tile on the strip until
// another is picked). Each tile is its look, its name and its key (1–9
// go to the first nine, hidden ones too), and a ⋯ with the strip menu's
// own rows (Duplicate, Show on / Hide from the strip, Move up / down,
// Remove). A tile drags (useDragOrder with zones, "hold") within its zone
// or across, under the strip's caps (movePresetTo: a fifth on the strip or
// the last one off it is refused: the zone is marked and says why, and a
// release there leaves the pill saying it too); its arrow keys, Home and
// End move it within its zone. A press selects it for the editor: its name
// (none: it is called by its look), its style and its color from the Text
// highlights group or any color, its Position (BarConfigurator's
// PositionRow), and the menu's actions as buttons, so the keyboard reaches
// each of them. Add highlighter and Reset (the one highlighter an account
// starts with) are on the section's rule. Every write is a command of
// useTextHighlighter's (`hl`, App's textHighlighter), the strip's own, so
// each says in the pill what the strip's menu says (Remove, a hide by drag
// and Reset with an Undo).
import React from "react";
import { createPortal } from "react-dom";
import { FormNotice, Section } from "./SettingsKit";
import { Caption, NameInput } from "./SettingsPaneKit";
import { PositionRow } from "./BarConfigurator";
import { SECTION_PREFS } from "./sectionPrefs.js";
import {
  MARK_STYLES, MAX_PRESETS, MAX_PRESET_NAME, MAX_SHOWN_PRESETS, hiddenPresets, presetFor, presetKey, presetLook, presetName, shownPresets,
} from "../shared/model/markStyle.js";
import { colorName, highlightColor, pickerColors } from "../shared/model/palette.js";
import { ColorPicker } from "../shared/ui/ColorPicker";
import { ContextMenu, MenuButton, MenuDivider, MenuItem } from "../shared/ui/Menus";
import { useDragOrder } from "../shared/ui/useDragOrder.js";
import { HighlighterGlyph, StyleRow, SwatchRow } from "../pdf/MarkTools.jsx";
import {
  ChevronDownIcon, ChevronUpIcon, DuplicateIcon, EyeIcon, EyeOffIcon, PipetteIcon, PlusIcon, Trash2Icon,
} from "../shared/ui/Icons";
import { t } from "../shared/i18n/i18n.js";
import "./textHighlighters.css";

// The next look no highlighter has: a wash in the first Text highlights
// swatch no wash highlighter has, then an underline, a wavy underline and a
// strikethrough the same way; the first swatch's wash when every one is taken.
function nextLook(list, colors) {
  for (const style of MARK_STYLES) {
    const c = colors.find((s) => !presetFor(list, style, s));
    if (c) return { style, color: { hex: c.hex, alpha: c.alpha } };
  }
  return { style: "highlight", color: colors[0] };
}

const around = (el, by = 8) => {
  const r = el?.getBoundingClientRect();
  return r ? { left: r.left - by, right: r.right + by, top: r.top - by, bottom: r.bottom + by } : null;
};
const tileFace = (id) => `[data-order-id="${id}"] .hlTileFace`;

// What the strip's caps allow `p` in `list`: why Show on the strip, Hide
// from the strip (and Remove) or Duplicate is off, "" where it is not.
function caps(list, p) {
  const shown = shownPresets(list).length;
  return {
    toggle: p.hidden
      ? (shown >= MAX_SHOWN_PRESETS ? t("Up to {n} on the strip", { n: MAX_SHOWN_PRESETS }) : "")
      : (shown <= 1 ? t("One stays on the strip") : ""),
    remove: !p.hidden && shown <= 1 ? t("One stays on the strip") : "",
    copy: list.length >= MAX_PRESETS ? t("Up to {n} highlighters", { n: MAX_PRESETS }) : "",
  };
}

// One highlighter's tile: its face selects it for the editor, drags it, and
// moves it with the arrow keys, Home and End; its ⋯ the menu.
function HighlighterTile({ p, list, open, editorId, lifted, onOpen, onMenu, sourceProps, keyProps }) {
  const name = presetName(p);
  const key = presetKey(list, p.id);
  return (
    <div role="listitem" data-order-id={p.id} className={`hlTile${p.hidden ? " off" : ""}${open ? " selected" : ""}${lifted ? " lifted" : ""}`}>
      <button type="button" className="hlTileFace" aria-current={open ? "true" : undefined} aria-controls={editorId}
        aria-keyshortcuts="ArrowLeft ArrowRight Home End" title={t("Edit {name}", { name })} onClick={onOpen}
        {...sourceProps(p.id)} {...keyProps(p.id)}>
        <span className="hlTileGlyph" aria-hidden="true"><HighlighterGlyph preset={p} /></span>
        <span className="hlTileName">{name}</span>
        {key ? <span className="hlKey" title={t("Key {n}", { n: key })}>{key}</span> : null}
      </button>
      <MenuButton open={(e) => onMenu(p.id, e)} label={t("Actions for {name}", { name })} />
    </div>
  );
}

// The selected highlighter's editor, in the rows a bar's card has: its
// name, style and color, its Position within its zone, and the menu's
// actions (`act`).
function HighlighterEditor({ p, hl, colors, id, group, act }) {
  const [custom, setCustom] = React.useState(false); // the color picker open
  const name = presetName(p);
  const look = presetLook(p);
  const key = presetKey(hl.list, p.id);
  const edit = (patch) => hl.edit(p.id, patch);
  const off = caps(hl.list, p);
  return (
    <div className="hlEditor" id={id} role="region" aria-label={t("Edit {name}", { name })}>
      <div className="hlEditorHead">
        {/* the look in a bar card's tile, so the name stands where a bar item's label does */}
        <span className="barCardIcon" aria-hidden="true"><span className="hlTileGlyph"><HighlighterGlyph preset={p} /></span></span>
        <NameInput className="aiKeyInput hlName" value={p.name} allowEmpty maxLength={MAX_PRESET_NAME} placeholder={look}
          aria-label={t("Name of {look}", { look })} onCommit={(next) => edit({ name: next })} />
        <span className="hlEditorWhere">{key ? t("Key {n}", { n: key }) : ""}</span>
      </div>
      <div className="barCardRow">
        <span className="barCardLabel">{t("Style")}</span>
        <StyleRow value={p.style} color={highlightColor(p.color)} onPick={(style) => edit({ style })} />
      </div>
      <div className="barCardRow">
        <span className="barCardLabel">{t("Color")}</span>
        <div className="paletteSwatches" role="group" aria-label={t("Colors of {name}", { name })}>
          <SwatchRow colors={colors} style={p.style}
            selected={(c) => c.hex === p.color.hex && Math.abs(c.alpha - p.color.alpha) < 0.005}
            label={(c) => t("{color} for this highlighter", { color: t(colorName(c)) })}
            onPick={(c) => edit({ color: { hex: c.hex, alpha: c.alpha } })} />
          <button type="button" className={"colorBtn inkSwatch paletteSwatch paletteAdd" + (custom ? " selected" : "")} aria-pressed={custom}
            title={t("Another color")} aria-label={t("Another color for {name}", { name })}
            onClick={() => setCustom(!custom)}><PipetteIcon size={14} /></button>
        </div>
      </div>
      {custom ? (
        <div className="paletteEditor" role="group" aria-label={t("Edit color")}>
          <ColorPicker value={p.color} onChange={(c) => edit({ color: c })} />
          <div className="paletteEditorSide">
            <span className="paletteEditorName">{t(colorName(p.color))}</span>
            <span className="settingDesc">{t("A wash uses the opacity; a line is drawn in a deeper tone of the color, opaque.")}</span>
          </div>
        </div>
      ) : null}
      <PositionRow label={name} at={group.indexOf(p)} count={group.length} onStep={(by) => hl.move(p.id, by)} />
      <div className="hlEditorActions">
        {/* one button whichever way, so the focus stays on it */}
        <button type="button" className="uiBtn sm" disabled={!!off.toggle} title={off.toggle || undefined}
          onClick={() => (p.hidden ? act.show(p) : act.hide(p))}>
          {p.hidden ? <EyeIcon size={14} /> : <EyeOffIcon size={14} />}{p.hidden ? t("Show on the strip") : t("Hide from the strip")}
        </button>
        <button type="button" className="uiBtn sm" disabled={!!off.copy} title={off.copy || undefined} onClick={() => act.duplicate(p)}>
          <DuplicateIcon size={14} />{t("Duplicate")}
        </button>
        <button type="button" className="uiBtn sm danger hlEditorRemove" disabled={!!off.remove} title={off.remove || undefined}
          onClick={() => act.remove(p)}>
          <Trash2Icon size={14} />{t("Remove")}
        </button>
      </div>
    </div>
  );
}

// `hl` useTextHighlighter's commands and the list in effect (`hl.list`),
// `presets` the stored list ([] while none is: nothing to reset), `palette`;
// `stripHidden` while Viewer tools hides the strip's highlighter buttons,
// which `onShowStrip` puts back.
export function TextHighlighters({ hl, presets, palette, stripHidden = false, onShowStrip }) {
  const list = hl.list;
  const colors = pickerColors(palette, "highlight");
  const [openId, setOpenId] = React.useState(null);
  const [menu, setMenu] = React.useState(null); // {id, x, y}
  const [said, setSaid] = React.useState("");
  const shown = shownPresets(list), hidden = hiddenPresets(list);
  // the picked tile, else the strip's first, so the editor always shows one
  const open = list.find((p) => p.id === openId) || shown[0] || list[0] || null;
  const editorId = React.useId();
  const tiles = { shown: React.useRef(null), hidden: React.useRef(null) };
  const areas = { shown: React.useRef(null), hidden: React.useRef(null) };
  const rootRef = React.useRef(null);
  const refocus = React.useRef(null); // a selector in the section that takes the focus once rendered
  const find = (id) => list.find((p) => p.id === id);
  const drop = (id, to, zone) => {
    const next = hl.moveTo(id, { hidden: zone === "hidden", to });
    if (!next) return;
    const p = next.find((x) => x.id === id);
    const group = next.filter((x) => !!x.hidden === !!p.hidden);
    refocus.current = tileFace(id);
    setSaid(t("{label}: {where}, {n} of {count}", { label: presetName(p), where: p.hidden ? t("Hidden highlighters") : t("On the strip"), n: group.indexOf(p) + 1, count: group.length }));
  };
  // Why a zone does not take the dragged tile, while it is over it.
  const refusal = (zone) => (zone === "shown" ? t("Up to {n} on the strip", { n: MAX_SHOWN_PRESETS }) : t("One stays on the strip"));
  const { sourceProps, keyProps, drag } = useDragOrder({
    containerRef: tiles.shown, start: "hold", onMove: drop, onStatus: setSaid,
    // the hook's own move says why in the pill
    onRefuse: (id, zone) => hl.moveTo(id, { hidden: zone === "hidden", to: 0 }),
    zones: [
      { id: "shown", ref: tiles.shown, wrap: true, bounds: () => around(areas.shown.current),
        accepts: (id) => !find(id)?.hidden || shown.length < MAX_SHOWN_PRESETS },
      { id: "hidden", ref: tiles.hidden, wrap: true, bounds: () => around(areas.hidden.current),
        accepts: (id) => !!find(id)?.hidden || shown.length > 1 },
    ],
  });
  React.useEffect(() => {
    const at = refocus.current;
    if (!at) return;
    refocus.current = null;
    rootRef.current?.querySelector(at)?.focus({ preventScroll: true });
  });
  const add = () => {
    const id = hl.saveLook(nextLook(list, colors));
    if (id) setOpenId(id);
  };
  // The menu's and the editor's actions. A Duplicate opens the copy's
  // editor at its name; a Remove hands the focus to a neighbour's tile,
  // and the editor too where it showed the one removed.
  const act = {
    show: (p) => hl.show(p.id),
    hide: (p) => hl.hide(p.id),
    duplicate: (p) => {
      const id = hl.duplicate(p.id, { arm: false });
      if (!id) return;
      setOpenId(id);
      refocus.current = ".hlEditor .hlName";
    },
    remove: (p) => {
      if (caps(list, p).remove) return;
      const group = p.hidden ? hidden : shown;
      const at = group.indexOf(p);
      const near = group[at + 1] || group[at - 1] || list.find((x) => x.id !== p.id);
      hl.remove(p.id);
      if (open?.id === p.id) setOpenId(near?.id ?? null);
      if (near) refocus.current = tileFace(near.id);
    },
  };
  // A zone: On the strip at the card's top, unframed; Hidden highlighters
  // its tray, dashed as a bar configurator's (a menu, not the strip).
  const zone = (id, items, { icon: Icon, caption, detail, empty }) => {
    const refused = drag?.refused === id;
    return (
      <div className={`hlZone${drag?.zone === id ? " dropping" : refused ? " refused" : ""}`} data-zone={id} ref={areas[id]}>
        <div className="hlZoneHead">
          {Icon ? <Icon size={14} /> : null}
          <span>{caption}</span>
          <span className={`hlZoneCount${refused ? " why" : ""}`}>{refused ? refusal(id) : detail}</span>
        </div>
        <div className="hlTiles" ref={tiles[id]} role="list" aria-label={caption}>
          {items.map((p) => (
            <HighlighterTile key={p.id} p={p} list={list} open={open?.id === p.id} editorId={editorId} lifted={drag?.id === p.id}
              onOpen={() => setOpenId(p.id)} sourceProps={sourceProps} keyProps={keyProps}
              onMenu={(pid, e) => setMenu({ id: pid, x: e.clientX, y: e.clientY })} />
          ))}
          {!items.length ? <span className="hlZoneEmpty">{empty}</span> : null}
          {drag?.zone === id && drag.bar ? <span className="dropBar" style={drag.bar} aria-hidden="true" /> : null}
        </div>
      </div>
    );
  };
  const m = menu ? find(menu.id) : null;
  const group = m ? (m.hidden ? hidden : shown) : [];
  const at = m ? group.indexOf(m) : -1;
  const off = m ? caps(list, m) : null;
  const closing = (run) => () => { setMenu(null); run(); };
  const dragged = drag ? find(drag.id) : null;
  return (
    <Section title={t("Text highlighters")} scope="account" prefs={SECTION_PREFS.toolbars["Text highlighters"]} plain
      action={(
        <>
          <button type="button" className="uiBtn sm" disabled={list.length >= MAX_PRESETS}
            title={list.length >= MAX_PRESETS ? t("Up to {n} highlighters", { n: MAX_PRESETS }) : undefined} onClick={add}>
            <PlusIcon size={14} />{t("Add highlighter")}
          </button>
          <button type="button" className="uiBtn sm" disabled={!presets?.length}
            title={t("Back to the one highlighter an account starts with")} onClick={hl.reset}>
            {t("Reset")}
          </button>
        </>
      )}>
      <div className="barCfg hlCfg" data-frame="highlighters" ref={rootRef} role="group" aria-label={t("Text highlighters")}>
        {stripHidden ? (
          <FormNotice tone="info" className="hlStripOff">
            <span>{t("Hidden from the strip: these are in its ⋯ menu.")}</span>
            {onShowStrip ? <button type="button" className="uiBtn sm" onClick={onShowStrip}>{t("Show on the strip")}</button> : null}
          </FormNotice>
        ) : null}
        {/* the strip's tiles and their line, held together as a bar's miniature and its line are */}
        <div className="barCfgStage">
          {zone("shown", shown, {
            caption: t("On the strip"), detail: t("{n} of {max}", { n: shown.length, max: MAX_SHOWN_PRESETS }),
            empty: t("Drag a highlighter here to put it on the strip."),
          })}
          <Caption className="barLegend" title={t("Each is a style and a color, named if you like. The shown ones are buttons on the viewer's strip and in the selection bar; hidden ones are rows of a highlighter's menu, and the keys count them too.")}>
            {t("Up to {n} show on the strip; keys 1–9 choose them in this order", { n: MAX_SHOWN_PRESETS })}
          </Caption>
        </div>
        {zone("hidden", hidden, {
          icon: EyeOffIcon, caption: t("Hidden highlighters"), detail: t("In a highlighter's menu"),
          empty: t("Drag one here to keep it off the strip."),
        })}
        {open ? (
          <HighlighterEditor key={open.id} p={open} hl={hl} colors={colors} id={editorId} act={act}
            group={open.hidden ? hidden : shown} />
        ) : null}
        <span className="srOnly" aria-live="polite">{drag?.refused ? refusal(drag.refused) : said}</span>
      </div>
      {m ? (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} aria-label={t("Actions for {name}", { name: presetName(m) })}>
          <MenuItem icon={DuplicateIcon} disabled={!!off.copy} title={off.copy || undefined} onClick={closing(() => act.duplicate(m))}>
            {t("Duplicate")}
          </MenuItem>
          {m.hidden ? (
            <MenuItem icon={EyeIcon} disabled={!!off.toggle} title={off.toggle || undefined} onClick={closing(() => act.show(m))}>{t("Show on the strip")}</MenuItem>
          ) : (
            <MenuItem icon={EyeOffIcon} disabled={!!off.toggle} title={off.toggle || undefined} onClick={closing(() => act.hide(m))}>{t("Hide from the strip")}</MenuItem>
          )}
          <MenuItem icon={ChevronUpIcon} disabled={at <= 0} onClick={() => hl.move(m.id, -1)}>{t("Move up")}</MenuItem>
          <MenuItem icon={ChevronDownIcon} disabled={at >= group.length - 1} onClick={() => hl.move(m.id, 1)}>{t("Move down")}</MenuItem>
          <MenuDivider />
          <MenuItem icon={Trash2Icon} danger disabled={!!off.remove} title={off.remove || undefined} onClick={closing(() => act.remove(m))}>
            {t("Remove")}
          </MenuItem>
        </ContextMenu>
      ) : null}
      {dragged ? createPortal(
        <div className="dragGhost hlGhost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <span className="hlTileGlyph"><HighlighterGlyph preset={dragged} /></span>{presetName(dragged)}
        </div>,
        document.body,
      ) : null}
    </Section>
  );
}
