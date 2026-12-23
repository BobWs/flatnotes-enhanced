/**
 * previewTruncate.js
 *
 * Shortens a note for the preview popup without cutting through a fenced
 * block: a half-cut ```spreadsheet fence would render as broken text instead of
 * a table.
 */

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/**
 * @param {string} content markdown
 * @param {number} limit   approximate maximum length in characters
 * @returns {string} the content, or its first lines (up to the end of the line
 *          that crosses the limit, outside any fence) followed by an ellipsis
 */
export function truncateMarkdown(content, limit) {
  if (content.length <= limit) return content;

  const lines = content.split("\n");
  let chars = 0;
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = FENCE.exec(line);
    if (m) {
      if (!fence) fence = { char: m[1][0], len: m[1].length };
      else if (m[1][0] === fence.char && m[1].length >= fence.len && m[2].trim() === "") fence = null;
    }
    chars += line.length + 1;
    if (chars >= limit && !fence) {
      if (i === lines.length - 1) return content;
      // One enormous line: fall back to a plain cut.
      if (line.length > limit) return content.substring(0, limit) + "\n\n…";
      return lines.slice(0, i + 1).join("\n") + "\n\n…";
    }
  }
  return content;
}
