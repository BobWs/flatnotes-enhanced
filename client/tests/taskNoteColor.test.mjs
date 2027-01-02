import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrastRatio, blend, parseTriplet } from "../components/toastui/colorContrast.js";

// Reads the real theme colours (client/style.css) and the note colour rules
// (ToastViewer.vue), so a new or edited theme that makes task notes hard to read fails here.
const styleCss = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const viewer = readFileSync(new URL("../components/toastui/ToastViewer.vue", import.meta.url), "utf8");

function themes() {
  const out = {};
  for (const m of styleCss.matchAll(/body(?:\.(dark|theme-[\w-]+))?\s*\{([^}]*)\}/g)) {
    const text = /--theme-text:\s*([\d ]+);/.exec(m[2]);
    const background = /--theme-background:\s*([\d ]+);/.exec(m[2]);
    if (text && background) out[m[1] || "light"] = { text: parseTriplet(text[1]), background: parseTriplet(background[1]) };
  }
  return out;
}

function noteMix(theme) {
  const m = new RegExp(`body\\.${theme}\\s*\\{\\s*--ft-note-mix:\\s*(\\d+)%`).exec(viewer);
  return (m ? Number(m[1]) : 75) / 100;
}

test("every theme is found", () => {
  const names = Object.keys(themes());
  assert.ok(names.includes("light") && names.includes("dark"));
  assert.ok(names.length >= 18, `only ${names.length} themes found`);
});

test("task note text is readable and softer than the task text in every theme", () => {
  for (const [name, { text, background }] of Object.entries(themes())) {
    const note = blend(text, background, noteMix(name));
    const noteContrast = contrastRatio(note, background);
    assert.ok(noteContrast >= 4.5, `${name}: note contrast ${noteContrast.toFixed(2)}`);
    assert.ok(noteContrast < contrastRatio(text, background), `${name}: note is not softer than the task text`);
  }
});
