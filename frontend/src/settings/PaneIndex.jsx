// A long pane's sections as a slim bar of chips under its head
// (docs/dev/settings.md "Settings primitives"): it stays at the top of the
// pane while the pane scrolls, the chip of the section in view lit (a
// pill that slides from chip to chip), and a click on a chip scrolls its
// section up under the bar and focuses and marks the section's header, as
// a jump does (settingsNav.js landOn). On a narrow pane the chips scroll
// sideways, never wrapping, the lit one kept in view. One tab stop (the
// lit chip): ← → Home End move between the chips, Enter or Space jumps.
// Opt-in per pane:
// <PaneIndex sections={[t("Overview"), t("Log"), …]} /> under its PaneHead.
import React from "react";
import { t } from "../shared/i18n/i18n.js";
import { reducedMotion } from "../shared/ui/motion.js";
import { useSlidingPill } from "../shared/ui/MotionWidgets";
import { stepIndex } from "../shared/ui/listKeys.js";
import { useScrollEdges } from "../shared/ui/scrollEdges.js";
import { landOn } from "./settingsNav.js";
import "./paneIndex.css";

const asSection = (section) => (typeof section === "string" ? { label: section } : section);

// The element in the pane a section's label names: its Section header,
// before anything else that carries the same data-setting (a row).
function headOf(pane, label) {
  if (!pane) return null;
  let found = null;
  for (const el of pane.querySelectorAll("[data-setting]")) {
    if (el.dataset.setting !== label) continue;
    if (el.classList.contains("setSection")) return el;
    found ||= el;
  }
  return found;
}

function scrollerOf(el) {
  for (let box = el?.parentElement; box && box !== document.body; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box);
    if (overflowY === "auto" || overflowY === "scroll") return box;
  }
  return null;
}

// Room left between the bar and a section's header it brought up.
const GAP = 8;

// `sections`: the sections' titles, each the data-setting of its Section
// header, or {label, short, title, count, tone}: `short` the chip's words
// when the title is long, `title` its tooltip, `count` a number after the
// words (toned "warn" or "danger": a log's errors). `label` names the bar.
export function PaneIndex({ sections, label }) {
  const list = sections.filter(Boolean).map(asSection);
  const labels = list.map((section) => section.label);
  const labelsKey = labels.join("\n");
  const rootRef = React.useRef(null);
  const stripRef = React.useRef(null);
  const chipsRef = React.useRef(null);
  const [current, setCurrent] = React.useState(labels[0]);
  const [focused, setFocused] = React.useState(-1); // the chip the keys are on, while the bar has the focus
  // The section a click jumped to, kept lit while its scroll lasts and
  // until the pane is scrolled again (a section too near the pane's end to
  // come up under the bar stays lit).
  const jumped = React.useRef(null);
  const readRef = React.useRef(() => {}); // asks which section is in view, soon
  useSlidingPill(chipsRef, current);
  useScrollEdges(stripRef, "x");

  // Which section is in view: the last whose header has gone up past the
  // bar, or, at the pane's end, the last one showing. Headers crossing
  // the line just under the bar, and the pane's end coming in, ask again
  // (IntersectionObserver); so do sections drawn late (a read that came in).
  React.useEffect(() => {
    const root = rootRef.current;
    const pane = root?.closest(".settingsPane") || root?.parentElement;
    const scroller = scrollerOf(root);
    if (!pane || !scroller) return undefined;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (jumped.current) return;
      const box = scroller.getBoundingClientRect();
      const line = Math.max(root.getBoundingClientRect().bottom, box.top + root.offsetHeight) + GAP;
      const end = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      let at = 0;
      labels.forEach((name, i) => {
        const top = headOf(pane, name)?.getBoundingClientRect().top;
        if (top != null && (top <= line || (end && top < box.bottom))) at = i;
      });
      setCurrent(labels[at]);
    };
    const soon = () => { if (!frame) frame = requestAnimationFrame(read); };
    readRef.current = soon;
    const seen = new IntersectionObserver(soon, {
      root: scroller, threshold: [0, 1], rootMargin: `-${Math.round(root.offsetHeight + GAP)}px 0px 0px 0px`,
    });
    const watch = () => {
      for (const name of labels) {
        const head = headOf(pane, name);
        if (head) seen.observe(head);
      }
      if (pane.lastElementChild) seen.observe(pane.lastElementChild);
    };
    watch();
    let later = 0;
    const grown = new MutationObserver(() => { if (!later) later = requestAnimationFrame(() => { later = 0; watch(); soon(); }); });
    grown.observe(pane, { childList: true, subtree: true });
    soon();
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(later);
      seen.disconnect();
      grown.disconnect();
    };
  }, [labelsKey]);

  // Stuck at the pane's top (it stands 1 px above it), the bar draws its
  // hairline. Any other jump into the pane (a search result, a link from
  // another pane: their scrollIntoView) lands a header where this bar's
  // own does, GAP under it: --set-landing, which the headers' scroll margin
  // reads (settings.css).
  React.useEffect(() => {
    const root = rootRef.current;
    const scroller = scrollerOf(root);
    if (!root || !scroller) return undefined;
    const stuck = new IntersectionObserver(([entry]) => {
      root.toggleAttribute("data-stuck", entry.intersectionRatio < 1 && entry.boundingClientRect.top < entry.rootBounds.top + 1);
    }, { root: scroller, threshold: [1] });
    stuck.observe(root);
    const land = () => scroller.style.setProperty("--set-landing", `${root.offsetHeight + GAP}px`);
    const sized = new ResizeObserver(land);
    land();
    sized.observe(root);
    return () => { stuck.disconnect(); sized.disconnect(); scroller.style.removeProperty("--set-landing"); };
  }, []);

  // The lit chip stays in the strip's view.
  React.useEffect(() => {
    const strip = stripRef.current;
    const chip = chipsRef.current?.querySelector('[aria-current="true"]');
    if (!strip || !chip || strip.scrollWidth <= strip.clientWidth) return;
    const s = strip.getBoundingClientRect(), c = chip.getBoundingClientRect();
    const by = c.left < s.left ? c.left - s.left - GAP * 2 : c.right > s.right ? c.right - s.right + GAP * 2 : 0;
    if (by) strip.scrollBy({ left: by, behavior: reducedMotion() ? "instant" : "smooth" });
  }, [current]);

  const jump = (name) => {
    const root = rootRef.current;
    const pane = root.closest(".settingsPane") || root.parentElement;
    const head = headOf(pane, name);
    const scroller = scrollerOf(root);
    if (!head || !scroller) return;
    setCurrent(name);
    const by = head.getBoundingClientRect().top - (scroller.getBoundingClientRect().top + root.offsetHeight + GAP);
    if (Math.abs(by) > 1) {
      const mark = {};
      jumped.current = mark;
      // once the jump's scroll is over, the next scroll is the reader's own
      const release = () => {
        if (jumped.current !== mark) return;
        jumped.current = null;
        readRef.current();
      };
      let timer = 0;
      const settle = () => {
        scroller.removeEventListener("scrollend", settle);
        clearTimeout(timer);
        requestAnimationFrame(() => scroller.addEventListener("scroll", release, { once: true, passive: true }));
      };
      timer = setTimeout(settle, 900); // where scrollend never comes
      scroller.addEventListener("scrollend", settle);
      scroller.scrollBy({ top: by, behavior: reducedMotion() ? "instant" : "smooth" });
    }
    landOn(head);
  };

  const onKeyDown = (event) => {
    const chips = [...chipsRef.current.querySelectorAll(".paneIndexChip")];
    const at = chips.indexOf(document.activeElement);
    const next = at < 0 ? null : stepIndex(event.key, at, chips.length, { axis: "x" });
    if (next == null) return;
    event.preventDefault();
    chips[next].focus();
  };
  const lit = Math.max(0, labels.indexOf(current));
  const stop = focused >= 0 ? focused : lit;
  return (
    <div ref={rootRef} className="paneIndex">
      <div ref={stripRef} className="paneIndexStrip">
        <div ref={chipsRef} className="paneIndexChips" role="toolbar" aria-label={label || t("Sections")} onKeyDown={onKeyDown}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(-1); }}>
          <span className="slidePill" aria-hidden="true" />
          {list.map((section, i) => (
            <button key={section.label} type="button" className="paneIndexChip" tabIndex={i === stop ? 0 : -1}
              aria-current={section.label === current ? "true" : undefined} title={section.title || undefined}
              onFocus={() => setFocused(i)} onClick={() => jump(section.label)}>
              {section.short || section.label}
              {section.count != null ? <span className="paneIndexCount" data-tone={section.tone || undefined}>{section.count}</span> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
