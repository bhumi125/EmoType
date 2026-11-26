// Thai-aware text helpers. Thai has no spaces between words, so we rely on
// Intl.Segmenter (built into modern browsers) for word and grapheme breaks.

const hasSegmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function";
const wordSeg = hasSegmenter ? new Intl.Segmenter("th", { granularity: "word" }) : null;
const graphemeSeg = hasSegmenter ? new Intl.Segmenter("th", { granularity: "grapheme" }) : null;

/** Number of user-perceived characters (a Thai consonant + its marks = 1). */
export function glen(text) {
  if (!text) return 0;
  if (!graphemeSeg) return Array.from(text).length;
  let n = 0;
  for (const _ of graphemeSeg.segment(text)) n++;
  return n;
}

/** Word segments, whitespace kept as its own segments. */
export function thaiWords(text) {
  if (!text) return [];
  if (!wordSeg) return text.split(/(\s+)/).filter(Boolean);
  return Array.from(wordSeg.segment(text), (s) => s.segment);
}

const isSpace = (s) => /^\s+$/.test(s);

// Thai words that should not end a line: they bind to the next word
// (e.g. ความ|สุข, การ|งาน, ที่|ชอบ). Keeps line breaks readable.
const NO_BREAK_AFTER = new Set(["ความ", "การ", "ที่", "น่า", "ไม่", "ของ", "และ", "แต่", "กับ", "ให้", "จะ", "ได้", "ใน", "เพื่อ", "แค่", "ยัง"]);
const lastWord = (line) => {
  const ws = thaiWords(line.trim()).filter((w) => !isSpace(w));
  return ws[ws.length - 1] || "";
};

/**
 * Deterministic headline rule — NOT predicted by AI:
 * 1) If the message has several space/newline-separated phrases and the first
 *    is short (≤ 14 chars), the first phrase becomes the headline.
 * 2) Otherwise take leading words until the headline reaches ~4–10 chars (graphemes).
 * The remainder becomes the secondary lines; the full message is always shown
 * in small text on the poster as well.
 */
export function splitMessage(raw) {
  const full = String(raw || "").replace(/\s+/g, " ").trim();
  const phrases = String(raw || "").split(/\s+/).map((p) => p.trim()).filter(Boolean);
  if (!full) return { head: "", rest: "", full: "" };

  if (phrases.length > 1 && glen(phrases[0]) <= 14) {
    return { head: phrases[0], rest: phrases.slice(1).join(" "), full };
  }

  const words = thaiWords(full);
  let head = "";
  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i];
    if (isSpace(w)) {
      if (glen(head) >= 3) { i++; break; }
      head += w;
      continue;
    }
    const binds = NO_BREAK_AFTER.has(lastWord(head));
    if (!binds && glen(head) >= 4 && glen(head + w) > 10) break;
    head += w;
    if (glen(head) >= 7 && !NO_BREAK_AFTER.has(w)) { i++; break; }
  }
  head = head.trim();
  let rest = words.slice(i).join("").trim();
  // no lone tail: a single short leftover word (e.g. "ก้าวไปข้าง | หน้า") joins the LAST
  // headline line, keeping the headline's own break ("ก้าว / ไปข้างหน้า") — "\n" marks it
  if (head && rest && !/\s/.test(rest) && glen(rest) <= 4 && glen(head + rest) <= 14) {
    const lines = headlineLines(head);
    lines[lines.length - 1] += rest;
    head = lines.join("\n");
    rest = "";
  }
  return { head: head || full, rest: head ? rest : "", full };
}

/** Split a headline into 1–2 lines on a word boundary, balancing length. */
export function headlineLines(head) {
  if (head.includes("\n")) return head.split("\n"); // break already decided by splitMessage
  const parts = thaiWords(head).filter((w) => !isSpace(w));
  if (glen(head) < 5 || parts.length < 2) return [head];
  const total = glen(head);
  let best = 1;
  let bestDiff = Infinity;
  for (let k = 1; k < parts.length; k++) {
    const left = glen(parts.slice(0, k).join(""));
    const penalty = NO_BREAK_AFTER.has(parts[k - 1]) ? 100 : 0;
    const diff = Math.abs(total / 2 - left) + penalty;
    if (diff < bestDiff) { bestDiff = diff; best = k; }
  }
  return [parts.slice(0, best).join(""), parts.slice(best).join("")];
}

/** Greedy word wrap using a measuring function (px). */
export function wrapWords(text, maxWidth, measure) {
  const words = thaiWords(text);
  const lines = [];
  let line = "";
  for (const w of words) {
    const candidate = line + w;
    if (line && measure(candidate.trim()) > maxWidth) {
      let carry = "";
      const lw = lastWord(line);
      if (NO_BREAK_AFTER.has(lw) && line.trim().length > lw.length) {
        const trimmed = line.trimEnd();
        carry = trimmed.slice(trimmed.length - lw.length);
        line = trimmed.slice(0, trimmed.length - lw.length);
      }
      lines.push(line.trim());
      line = carry + (isSpace(w) ? "" : w);
    } else {
      line = candidate;
    }
    // A single word wider than the line: hard-break by graphemes.
    if (measure(line.trim()) > maxWidth && graphemeSeg) {
      let chunk = "";
      for (const { segment } of graphemeSeg.segment(line)) {
        if (chunk && measure(chunk + segment) > maxWidth) { lines.push(chunk); chunk = ""; }
        chunk += segment;
      }
      line = chunk;
    }
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
