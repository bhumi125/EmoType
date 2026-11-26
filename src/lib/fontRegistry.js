// =====================================================================
//  EMOTYPE Font Registry — which font the ARTWORK uses for each
//  data.visual.typographyPreset. Kept separate from the renderer so the
//  team can swap fonts without touching drawing code.
//
//  • Canonical preset names = what Backend Mapping v3 actually sends
//    (checked against visualFamilyMapping.mjs, 17 Nov 2026):
//      airy-display, light-dissolving, angular-tension, controlled-offset,
//      balanced-air, compressed-readable, sudden-reveal, purposeful-slant
//    Other names (nervous-offset, granular-pressure, radiant-reveal,
//    forward-anchored, unstable-offset, …) are aliases — see PRESET_ALIASES.
//  • main/accent pairs approved after Font A/B Round 2 (Art Direction v1, 17 Nov 2026).
//    Radiant Bloom accent = Torsilp Preatawan; other original pairs retained.
//    Values (scale / limits / ART_DIRECTION) can still be fine-tuned with
//    dev/font-ab.html without changing the mapping.
//  • Expressive fonts are used ONLY inside the artwork canvas. The website UI,
//    Reflection text and labels keep the readable Noto Sans Thai.
//  • Long text: display fonts that are hard to read in long lines fall back to
//    Noto Sans Thai automatically (headMax / restMax, counted in Thai
//    characters incl. marks as one).
//  • Every entry falls back to Noto Sans Thai if the file is missing, blocked
//    or fails to load — the artwork never breaks.
//
//  FONT FILES: copy the files from Emotions.zip into  public/fonts/  WITHOUT
//  renaming (e.g. public/fonts/SP_KinKuSi.ttf). .woff2/.woff/.ttf/.otf all
//  work. Only add fonts whose license allows web use — see public/fonts/README.txt.
// =====================================================================

import { glen } from "./thaiText.js";

export const FALLBACK_FAMILY = '"Noto Sans Thai Variable", "Noto Sans Thai", sans-serif';

/**
 * One entry per font family.
 *  base     file name in public/fonts without extension (same as Emotions.zip)
 *  weight   the single weight the file contains (never fake-bolded)
 *  scale    enlarges secondary lines for fonts that look small at the same px size
 *  headMax  longest headline line (Thai chars) before falling back to Noto
 *  restMax  longest secondary text (Thai chars) before falling back to Noto
 *  credit   attribution shown in the site footer / README
 */
export const FONTS = {
  "SP KinKuSi": {
    base: "SP_KinKuSi", weight: "400", headMax: 10, restMax: 14,
    credit: "SP_KinKuSi (กินกุซิ) — Supot Uprawan / SP-Font"
  },
  "Samphan Condensed": {
    base: "SamphanCondensed", weight: "400", scale: 1.35, headMax: 14, restMax: 16,
    credit: "Samphan Condensed — Gunn Jearpladit (Nutchanon Satanyasuwan), CC BY"
  },
  "Torsilp YaLuemChan": {
    base: "TorsilpYaLuemChan", weight: "400", headMax: 14, restMax: 32,
    credit: "Torsilp YaLuemChan — ระจัน, โรงเรียนสอนศิลปะทอศิลป์"
  },
  "Torsilp Preatawan": {
    base: "TorsilpPreatawan", weight: "400", headMax: 18, restMax: 48,
    credit: "Torsilp Preatawan — ระจัน (ภาณุพันธุ์ ตะลันกูล), โรงเรียนสอนศิลปะทอศิลป์"
  },
  "SOV BaanRai": { base: "SOV_BaanRai", weight: "400", headMax: 14, restMax: 32, credit: "SOV_BaanRai — uvSOV, SIL OFL" },
  "SOV SanYan": { base: "SOV_SanYan", weight: "400", headMax: 14, restMax: 32, credit: "SOV_SanYan — uvSOV, SIL OFL" },
  "SOV Saifai": { base: "SOV_Saifai", weight: "400", headMax: 14, restMax: 32, credit: "SOV_Saifai — uvSOV, SIL OFL" },
  "SOV SangNgao": { base: "SOV_SangNgao", weight: "400", headMax: 12, restMax: 24, credit: "SOV_SangNgao — uvSOV, SIL OFL" }
};

/**
 * typographyPreset (canonical) → { main, accent }   (Font Mapping v1 — approved)
 * main   = headline (the big Thai words)
 * accent = secondary lines (null → use main)
 */
export const FONT_REGISTRY = {
  "angular-tension": { main: "SP KinKuSi", accent: "Samphan Condensed" }, // Burn Fracture
  "airy-display": { main: "SOV BaanRai", accent: "Torsilp Preatawan" }, // Solar Silk
  "light-dissolving": { main: "Torsilp YaLuemChan", accent: "Torsilp Preatawan" }, // Mist Dissolve
  "controlled-offset": { main: "Torsilp Preatawan", accent: "SOV SanYan" }, // Nervous Haze
  "balanced-air": { main: "Torsilp Preatawan", accent: "SOV BaanRai" }, // Gentle Veil
  "compressed-readable": { main: "SOV Saifai", accent: "SOV SangNgao" }, // Granular Liquid (Disgust: main สายไฟ)
  "sudden-reveal": { main: "SOV SangNgao", accent: "Torsilp Preatawan" }, // Radiant Bloom (A/B round 2 → B)
  "purposeful-slant": { main: "Samphan Condensed", accent: "Torsilp Preatawan" } // Forward Tension (B, adaptive hero)
};

/**
 * Per-emotion font pair inside a shared preset.
 * Fear and Anxiety both get typographyPreset "controlled-offset" (Nervous Haze) from the
 * backend, so changing FONT_REGISTRY would change both. This table swaps the pair ONLY
 * when analysis.primaryEmotion matches AND the preset is the one listed — any other
 * emotion (e.g. anxiety) keeps the registry pair. Same font files → no extra loading.
 */
export const EMOTION_FONT_OVERRIDES = {
  fear: { preset: "controlled-offset", main: "SOV SanYan", accent: "Torsilp Preatawan" } // Fear: main สัญญาณ
};

/** { main, accent } for a preset, with the per-emotion override applied. null if unknown. */
export function fontPairFor(preset, emotion) {
  const key = normalizePreset(preset);
  const base = FONT_REGISTRY[key];
  if (!base) return null;
  const o = EMOTION_FONT_OVERRIDES[String(emotion || "").trim().toLowerCase()];
  return o && o.preset === key ? { main: o.main, accent: o.accent } : base;
}

/**
 * Approved Art Direction controls per preset (v1) — NOT an API change.
 * The renderer still computes the real size from the canvas, text length and free
 * space; these are targets / upper bounds only.
 *   heroScaleByLongestLine  headline enlargement target by the longest headline line
 *               (graphemes, glen). The renderer tries that scale, then steps down by
 *               0.05 to 1.0 and keeps the largest that fits WITHOUT squeezing the
 *               accent (Hero Priority). A plain `heroScale` number also works.
 *   trackingEm  extra headline letter-spacing      lineHeight  headline line height
 *   strokeEm    thin outline to thicken hairline display fonts (× headline size)
 *   halo        0–1 soft dark contrast pad behind each line (bright palettes)
 *   glow        0–1 multiplier for the light glow (lower = less washing-out)
 * Font-shape values (hero, tracking, lineHeight, stroke) apply only while the main
 * font is actually loaded; halo / glow also apply to the Noto fallback.
 */
export const ART_DIRECTION = {
  // Solar Silk: SOV BaanRai is a hairline script on a bright palette → thicken + contrast pad
  "airy-display": { strokeEm: 0.012, halo: 0.9, glow: 0.45 },
  // Forward Tension: Samphan Condensed has a small x-height → bigger hero, a little air, tighter lines
  "purposeful-slant": {
    trackingEm: 0.03,
    lineHeight: 1.06,
    heroScaleByLongestLine: [
      { maxGraphemes: 8, scale: 1.3 },
      { maxGraphemes: 15, scale: 1.2 },
      { maxGraphemes: 22, scale: 1.1 },
      { maxGraphemes: Infinity, scale: 1.0 }
    ]
  }
};
/** Same object under the name used in the Art Direction handoff (HANDOFF_TH.md). */
export const TYPOGRAPHY_ART_DIRECTION = ART_DIRECTION;

const longestLine = (headLines = []) => Math.max(0, ...(Array.isArray(headLines) ? headLines : []).map((x) => glen(String(x))));
const heroTarget = (cfg, longest) =>
  cfg.heroScaleByLongestLine ? cfg.heroScaleByLongestLine.find((e) => longest <= e.maxGraphemes)?.scale ?? 1 : cfg.heroScale || 1;

/**
 * Headline size suggestion for a preset (handoff API). null when the preset has no
 * headline tuning. The renderer applies it BEFORE layout and re-fits — see layoutText().
 */
export function getTypographyArtDirection(preset, headLines = []) {
  const cfg = ART_DIRECTION[normalizePreset(preset)];
  if (!cfg || !(cfg.heroScaleByLongestLine || cfg.heroScale || cfg.trackingEm || cfg.lineHeight)) return null;
  return { headScale: heroTarget(cfg, longestLine(headLines)), headTrackingEm: cfg.trackingEm || 0, headLineHeight: cfg.lineHeight || 0 };
}

const TUNE_KEYS = ["heroScale", "trackingEm", "lineHeight", "strokeEm", "halo", "glow"];

/** Backward-compatible names from older specs → canonical backend names. */
export const PRESET_ALIASES = {
  // font proposal draft
  "unstable-offset": "controlled-offset",
  "viscous-texture": "compressed-readable",
  "expansive-reveal": "sudden-reveal",
  "forward-lean": "purposeful-slant",
  // names used in our frontend notes before 17 Nov 2026 (NOT sent by backend v3)
  "nervous-offset": "controlled-offset",
  "granular-pressure": "compressed-readable",
  "radiant-reveal": "sudden-reveal",
  "forward-anchored": "purposeful-slant"
};

export const normalizePreset = (p) => PRESET_ALIASES[p] || p || "";

// ---------- loading ----------
const status = {}; // family → "loading" | "loaded" | "failed"
const pending = {};
const FORMATS = [["woff2", "woff2"], ["woff", "woff"], ["ttf", "truetype"], ["otf", "opentype"]];

function sourceFor(def) {
  if (def.url) return `url("${def.url}")`;
  // the browser tries each source in order and skips missing files
  return FORMATS.map(([ext, fmt]) => `url("/fonts/${def.base}.${ext}") format("${fmt}")`).join(", ");
}

function loadFamily(family) {
  if (status[family] === "loaded") return Promise.resolve(true);
  if (pending[family]) return pending[family];
  const def = FONTS[family];
  if (!def || typeof FontFace === "undefined") {
    status[family] = "failed";
    return Promise.resolve(false);
  }
  status[family] = "loading";
  pending[family] = new FontFace(family, sourceFor(def), { weight: def.weight || "400", display: "swap" })
    .load()
    .then((face) => {
      document.fonts.add(face);
      status[family] = "loaded";
      return true;
    })
    .catch(() => {
      status[family] = "failed"; // missing file / blocked / not a font → fallback
      return false;
    });
  return pending[family];
}

/** Load one family by name (used by the dev comparison page). */
export const loadFontFamily = loadFamily;
export const fontStatus = (family) => status[family] || "not requested";

const presetJobs = (preset, emotion) => {
  const entry = fontPairFor(preset, emotion);
  return entry ? [entry.main, entry.accent].filter(Boolean).map(loadFamily) : [];
};

/**
 * Start loading the fonts for a preset. Resolves when done (success or not)
 * or after `timeoutMs`, whichever comes first. Use artworkFontsSettled() as
 * well, so a font that arrives AFTER the timeout still triggers a redraw.
 */
export function loadArtworkFonts(preset, timeoutMs = 2500, emotion = "") {
  const jobs = presetJobs(preset, emotion);
  if (!jobs.length) return Promise.resolve();
  return Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, timeoutMs))]);
}

/** Resolves only when every font of the preset has finished (loaded or failed), no timeout. */
export const artworkFontsSettled = (preset, emotion = "") => Promise.all(presetJobs(preset, emotion));

/** Short key of the load state of a preset's fonts — changes when a font finishes. */
export function artworkFontKey(preset, emotion = "") {
  const entry = fontPairFor(preset, emotion);
  return entry ? [entry.main, entry.accent].map((f) => status[f] || "-").join("|") : "";
}

const stack = (family) => `"${family}", ${FALLBACK_FAMILY}`;

/**
 * CSS font-family strings the renderer should use right now.
 * @param {string} preset typographyPreset (canonical or alias)
 * @param {object} o
 * @param {boolean} o.forceFallback  use Noto for everything (comparison / debug)
 * @param {string[]} o.headLines     headline lines (to apply headMax)
 * @param {string} o.rest            secondary text (to apply restMax)
 * @param {object} [o.override]      DEV / A-B experiments only: { main?, accent?, heroScale?,
 *                                   trackingEm?, lineHeight?, strokeEm?, halo?, glow? } — applied to
 *                                   this one scene on top of the registry. FONT_REGISTRY is not changed.
 * @param {string} [o.emotion]       analysis.primaryEmotion — applies EMOTION_FONT_OVERRIDES (e.g. fear)
 */
export function resolveArtworkFonts(preset, { forceFallback = false, headLines = [], rest = "", override = null, emotion = "" } = {}) {
  const none = { head: FALLBACK_FAMILY, rest: FALLBACK_FAMILY, headLoaded: false, restLoaded: false, headWeight: null, restWeight: null, restScale: 1, headTune: null, notes: [] };
  const key = normalizePreset(preset);
  const base = fontPairFor(key, emotion);
  const entry = base || override?.main ? { main: override?.main || base?.main, accent: override?.accent !== undefined ? override.accent : base?.accent } : null;
  if (!entry || forceFallback) return none;
  const notes = [];

  const main = entry.main;
  let headLoaded = status[main] === "loaded";
  const longestHead = Math.max(0, ...headLines.map(glen));
  if (headLoaded && longestHead > (FONTS[main].headMax || 99)) {
    headLoaded = false;
    notes.push(`headline ${longestHead} chars > ${FONTS[main].headMax} → Noto`);
  }

  const restFamily = entry.accent || entry.main;
  let restLoaded = status[restFamily] === "loaded";
  const restLen = glen(rest);
  if (restLoaded && restLen > (FONTS[restFamily].restMax || 99)) {
    restLoaded = false;
    notes.push(`secondary ${restLen} chars > ${FONTS[restFamily].restMax} → Noto`);
  }

  return {
    head: headLoaded ? stack(main) : FALLBACK_FAMILY,
    rest: restLoaded ? stack(restFamily) : FALLBACK_FAMILY,
    headLoaded,
    restLoaded,
    headWeight: headLoaded ? FONTS[main].weight : null,
    restWeight: restLoaded ? FONTS[restFamily].weight : null,
    restScale: restLoaded ? FONTS[restFamily].scale || 1 : 1,
    // headline fine-tuning (only from an experiment override, only when the main font loaded)
    headTune: buildTune(key, override, headLoaded, headLines),
    notes
  };
}

function buildTune(key, override, headLoaded, headLines) {
  const cfg = ART_DIRECTION[key] || {};
  const t = { ...cfg, heroScale: heroTarget(cfg, longestLine(headLines)) };
  // A/B page: a plain number overrides the length table
  if (override) for (const k of TUNE_KEYS) if (override[k] !== undefined && override[k] !== "") t[k] = Number(override[k]);
  const out = { heroScale: 1, trackingEm: 0, lineHeight: 0, strokeEm: 0, halo: t.halo || 0, glow: t.glow ?? 1 };
  if (headLoaded) Object.assign(out, { heroScale: t.heroScale || 1, trackingEm: t.trackingEm || 0, lineHeight: t.lineHeight || 0, strokeEm: t.strokeEm || 0 });
  return out;
}

/** For the Debug panel. */
export function fontDebug(preset, emotion = "") {
  const key = normalizePreset(preset);
  const entry = fontPairFor(key, emotion);
  if (!entry) return { preset: preset || "(none)", main: "(none → Noto Sans Thai)", accent: "(none)" };
  const s = (f) => (f ? `${f} — ${status[f] || "not requested"}${status[f] === "loaded" ? "" : " → Noto Sans Thai"}` : "(none)");
  return { preset: key, main: s(entry.main), accent: s(entry.accent) };
}

/** Attribution lines for fonts that are actually loaded on this page. */
export function loadedFontCredits() {
  return Object.keys(FONTS)
    .filter((f) => status[f] === "loaded" && FONTS[f].credit)
    .map((f) => FONTS[f].credit);
}
