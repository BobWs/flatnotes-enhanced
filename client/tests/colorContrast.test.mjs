import test from "node:test";
import assert from "node:assert/strict";
import {
  contrastRatio, luminance, parseTriplet, blend,
  readableTextColor, textColorForBackground, parseHexColor, highlightTextColor,
} from "../components/toastui/colorContrast.js";

const DARK_BG = [34, 38, 44];
const LIGHT_BG = [255, 255, 255];

test("contrast ratio matches the WCAG reference values", () => {
  assert.equal(luminance([255, 255, 255]), 1);
  assert.equal(luminance([0, 0, 0]), 0);
  assert.equal(Math.round(contrastRatio([0, 0, 0], [255, 255, 255])), 21);
  assert.equal(contrastRatio([10, 20, 30], [10, 20, 30]), 1);
});

test("parseTriplet accepts space or comma separated triplets only", () => {
  assert.deepEqual(parseTriplet("34 38 44"), [34, 38, 44]);
  assert.deepEqual(parseTriplet("34, 38, 44"), [34, 38, 44]);
  assert.equal(parseTriplet("300 0 0"), null);
  assert.equal(parseTriplet("red"), null);
  assert.equal(parseTriplet(undefined), null);
});

test("blend layers a colour over a background", () => {
  assert.deepEqual(blend([255, 255, 255], [0, 0, 0], 0.5), [128, 128, 128]);
  assert.deepEqual(blend([10, 20, 30], [200, 200, 200], 1), [10, 20, 30]);
});

test("a readable colour is left alone", () => {
  assert.equal(readableTextColor([239, 68, 68], DARK_BG), null);
  assert.equal(readableTextColor([30, 41, 59], LIGHT_BG), null);
});

test("dark text on a dark theme is lifted until it reads", () => {
  const out = readableTextColor([30, 41, 59], DARK_BG);
  assert.ok(out);
  const rgb = parseTriplet(out.replace(/^rgb\(|\)$/g, ""));
  assert.ok(contrastRatio(rgb, DARK_BG) >= 4.5);
  assert.ok(rgb[2] >= rgb[0], "keeps the bluish hue");
});

test("white text on a light theme is darkened until it reads", () => {
  const out = readableTextColor([255, 255, 255], LIGHT_BG);
  const rgb = parseTriplet(out.replace(/^rgb\(|\)$/g, ""));
  assert.ok(contrastRatio(rgb, LIGHT_BG) >= 4.5);
});

test("missing input never throws", () => {
  assert.equal(readableTextColor(null, DARK_BG), null);
  assert.equal(readableTextColor([1, 2, 3], null), null);
  assert.equal(textColorForBackground(null, [1, 2, 3]), null);
});

test("a header background without text colour keeps theme text when it reads", () => {
  assert.equal(textColorForBackground([30, 41, 59], [230, 236, 245]), null);
});

test("a pale header background in a dark theme gets dark text", () => {
  assert.equal(textColorForBackground([254, 240, 138], [230, 236, 245]), "rgb(15, 23, 42)");
});

test("a dark header background in a light theme gets white text", () => {
  assert.equal(textColorForBackground([30, 41, 59], [15, 23, 42]), "rgb(255, 255, 255)");
});

test("parseHexColor reads 3, 6 and 8 digit hex and nothing else", () => {
  assert.deepEqual(parseHexColor("#ffcccc"), [255, 204, 204]);
  assert.deepEqual(parseHexColor("#FC0"), [255, 204, 0]);
  assert.deepEqual(parseHexColor("#11223344"), [17, 34, 51]);
  assert.equal(parseHexColor("yellow"), null);
  assert.equal(parseHexColor("#12"), null);
  assert.equal(parseHexColor(undefined), null);
});

test("highlight text is dark on light highlights and white on dark ones", () => {
  assert.equal(highlightTextColor("#ffffcc"), "rgb(0, 0, 0)");
  assert.equal(highlightTextColor("#ffcccc"), "rgb(0, 0, 0)");
  assert.equal(highlightTextColor("#1e3a8a"), "rgb(255, 255, 255)");
  assert.equal(highlightTextColor("not-a-colour"), null);
});

test("highlight text reads on any background colour", () => {
  const rgb = (css) => css.match(/\d+/g).map(Number);
  for (let r = 0; r < 256; r += 15) {
    for (let g = 0; g < 256; g += 15) {
      for (let b = 0; b < 256; b += 15) {
        const bg = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
        const text = rgb(highlightTextColor(bg));
        assert.ok(contrastRatio(text, [r, g, b]) >= 4.5, `${bg} has contrast ${contrastRatio(text, [r, g, b])}`);
      }
    }
  }
});
