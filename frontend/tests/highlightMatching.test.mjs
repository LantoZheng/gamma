// Reading & editing › Opening & replacing PDFs › Highlight matching
// (settings/highlightMatching.js): the presets stand for pairs of the two
// thresholds the server's highlight run reads, Balanced for the defaults,
// Custom for any other pair.
import test from "node:test";
import assert from "node:assert/strict";
import { MATCHING_PRESETS, matchingPreset } from "../src/settings/highlightMatching.js";
import { PREFS, readProfile } from "../src/app/prefDefs.js";

test("Balanced is the preferences' defaults, so a new account reads as it", () => {
  assert.equal(matchingPreset(PREFS.relocateMinMatch.default, PREFS.relocateExactChars.default), "balanced");
});

test("every preset is a pair the profile keeps as it is, and they run from strict to loose", () => {
  for (const [id, , { min, exact }] of MATCHING_PRESETS) {
    assert.deepEqual(readProfile({ relocateMinMatch: min, relocateExactChars: exact }), { relocateMinMatch: min, relocateExactChars: exact }, id);
    assert.equal(matchingPreset(min, exact), id);
  }
  const mins = MATCHING_PRESETS.map(([, , v]) => v.min);
  const exacts = MATCHING_PRESETS.map(([, , v]) => v.exact);
  assert.deepEqual(mins, [...mins].sort((a, b) => b - a), "each one moves more than the one before");
  assert.deepEqual(exacts, [...exacts].sort((a, b) => b - a));
});

test("a pair no preset has is Custom, one number off included", () => {
  assert.equal(matchingPreset(80, 13), "custom");
  assert.equal(matchingPreset(85, 12), "custom");
  assert.equal(matchingPreset(100, 12), "custom", "a preset's percentage with another's characters");
});
