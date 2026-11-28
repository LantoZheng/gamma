// Reading & editing › Opening & replacing PDFs › Highlight matching: the two
// thresholds a replaced PDF's highlight run goes by (prefDefs.js
// relocateMinMatch, relocateExactChars; docs/dev/highlight_relocation.md
// "The thresholds") offered as three named presets, Custom for any other
// pair. Pure, so node tests it (tests/highlightMatching.test.mjs).
import { T } from "../shared/i18n/locales.js";

// id, its word, {min: how alike a changed passage must read to move, in %,
// exact: the characters a passage needs before it may match roughly}.
// Balanced is the preferences' defaults.
export const MATCHING_PRESETS = [
  ["strict", T("Strictly"), { min: 100, exact: 20 }],
  ["balanced", T("Balanced"), { min: 80, exact: 12 }],
  ["loose", T("Loosely"), { min: 65, exact: 6 }],
];

// The preset a pair of stored thresholds is, or "custom".
export function matchingPreset(min, exact) {
  return MATCHING_PRESETS.find(([, , v]) => v.min === min && v.exact === exact)?.[0] || "custom";
}
