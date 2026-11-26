// EMOTYPE poster renderer — draws the whole artwork (aurora + Thai type +
// editorial marks) into ONE canvas, so a paused frame can be saved as PNG
// exactly as it is displayed.
//
// Inputs come straight from the backend `visual` object. Shared scale:
//   flowSpeed  0 … 1+   → art-time speed = 0.15 + flowSpeed × 1.2
//   blur       px       → softness of the aurora layer + glow on type
//   distortion 0 … 1    → ribbon wobble + chromatic shimmer on headline
//   layerCount 1 … 6    → number of aurora ribbons (≈ 2.2 per layer, max 9)

import { mulberry32 } from "./seededRandom.js";
import { splitMessage, headlineLines, wrapWords } from "./thaiText.js";
import { resolveArtworkFonts, normalizePreset } from "./fontRegistry.js";

export const POSTER_W = 1080;
export const POSTER_H = 1440;
const BLUR_W = 360;
const BLUR_H = 480;
const TAU = Math.PI * 2;

const DISPLAY = '"Noto Serif Thai Variable", "Noto Sans Thai Variable", serif';
const SANS = '"Noto Sans Thai Variable", sans-serif';
// Headline: loopless Thai sans (closest to the reference's modern display type)
const HEAD = SANS;
const LATIN = '"Jost Variable", "Noto Sans Thai Variable", sans-serif';

export async function ensurePosterFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  const sample = "ฉันโอเค เหนื่อย EMOTYPE 0123";
  await Promise.all([
    document.fonts.load(`300 120px "Noto Serif Thai Variable"`, sample),
    document.fonts.load(`400 40px "Noto Sans Thai Variable"`, sample),
    document.fonts.load(`400 40px "Jost Variable"`, sample)
  ]).catch(() => {});
}

// ---------- colour helpers ----------
function hexToRgb(hex) {
  let h = String(hex || "").trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** Validate/clamp the backend `visual` object; never invents emotion data. */
export function normalizeVisual(visual = {}) {
  let palette = (Array.isArray(visual.palette) ? visual.palette : []).map(hexToRgb).filter(Boolean);
  if (palette.length === 0) palette = [[88, 67, 141], [144, 220, 203], [233, 175, 201]];
  while (palette.length < 3) palette.push(mix(palette[palette.length - 1], [255, 255, 255], 0.35));

  let spacingEm = 0.04;
  const ls = String(visual.letterSpacing ?? "");
  if (ls.endsWith("em")) spacingEm = num(parseFloat(ls), 0.04);
  else if (ls.endsWith("px")) spacingEm = num(parseFloat(ls), 0) / 100;
  else if (ls) spacingEm = num(parseFloat(ls), 0.04);

  return {
    palette,
    blur: clamp(num(visual.blur, 18), 0, 60),
    fontWeight: clamp(Math.round(num(visual.fontWeight, 350)), 100, 900),
    flowSpeed: clamp(num(visual.flowSpeed, 0.35), 0, 2),
    spacingEm: clamp(spacingEm, -0.02, 0.14), // Thai marks break apart beyond this
    layerCount: clamp(Math.round(num(visual.layerCount, 3)), 1, 6),
    distortion: clamp(num(visual.distortion, 0.1), 0, 1),
    style: String(visual.style || "aurora-typography")
  };
}

export const speedFactor = (v) => 0.15 + v.flowSpeed * 1.2;

// ---------- grain (shared) ----------
let grainCanvas = null;
function getGrain() {
  if (grainCanvas) return grainCanvas;
  grainCanvas = document.createElement("canvas");
  grainCanvas.width = grainCanvas.height = 192;
  const g = grainCanvas.getContext("2d");
  const img = g.createImageData(192, 192);
  const rand = mulberry32(7);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + rand() * 145;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return grainCanvas;
}

const filterSupported = (() => {
  if (typeof document === "undefined") return false;
  const c = document.createElement("canvas").getContext("2d");
  return c && "filter" in c;
})();

// ---------- mood visual variants ----------
// A visual choice made by the user on the Reflection page. Applied ON TOP of
// the backend's visual values; never sent to the backend or the AI.
export const MOOD_VISUALS = [
  { id: "soft", name: "Soft", th: "นุ่ม ฟุ้ง" },
  { id: "layered", name: "Layered", th: "ซ้อนหลายชั้น" },
  { id: "floating", name: "Floating", th: "ลอย ช้า" },
  { id: "fractured", name: "Fractured", th: "แตก เหลื่อม" }
];

function applyVariant(v, variant) {
  const o = { ...v };
  if (variant === "soft") {
    o.blur = clamp(v.blur * 1.4 + 6, 0, 60);
    o.distortion = v.distortion * 0.5;
  } else if (variant === "layered") {
    o.layerCount = Math.min(8, v.layerCount + 2);
  } else if (variant === "floating") {
    o.flowSpeed = v.flowSpeed * 0.7;
  } else if (variant === "fractured") {
    o.distortion = clamp(Math.max(v.distortion, 0.3) + 0.25, 0, 1);
  }
  return o;
}

// ---------- scene ----------
/**
 * @param {object} p
 * @param {object} p.analysis  backend analysis (uses .text and keyword arrays only)
 * @param {object} p.visual    backend visual
 * @param {number} p.seed      composition seed
 * @param {string} p.label     small honest provenance label drawn on poster
 */
export function createScene({ analysis, visual, seed = 1, label = "", variant = "", title = "", legacy = false, registryFonts = true, fontOverride = null, bgMotion = null }) {
  const v = applyVariant(normalizeVisual(visual), variant);
  // v3 Visual Family (null → fall back to the original aurora renderer)
  const fam = legacy ? null : parseFamily(visual);
  if (fam) applyTypographyPreset(v, fam);
  const rand = mulberry32(seed);
  const pal = v.palette;

  const count = clamp(Math.round(v.layerCount * 2.2), 3, variant === "layered" ? 14 : 9);
  const ribbons = [];
  for (let i = 0; i < count; i++) {
    ribbons.push({
      c1: pal[i % pal.length],
      c2: pal[(i + 1 + Math.floor(rand() * 2)) % pal.length],
      y: 0.08 + rand() * 0.84,
      amp: 0.06 + rand() * 0.16,
      freq: 0.5 + rand() * 1.3,
      phase: rand() * TAU,
      thick: 0.1 + rand() * 0.22,
      tilt: (rand() - 0.5) * 1.1,
      speed: (0.45 + rand() * 0.9) * (rand() < 0.5 ? -1 : 1),
      alpha: 0.5 + rand() * 0.4
    });
  }
  const setCount = variant === "layered" ? 5 : variant === "soft" ? 2 : 3;
  const strandSets = Array.from({ length: setCount }, (_, k) => ({
    ribbon: ribbons[(k * 3 + Math.floor(rand() * 3)) % ribbons.length],
    lines: (variant === "soft" ? 6 : 10) + Math.floor(rand() * 8),
    spread: 0.05 + rand() * 0.08
  }));
  const blobs = [0, 1, 2].map((k) => ({
    c: pal[k % pal.length],
    x: 0.15 + rand() * 0.7,
    y: 0.15 + rand() * 0.7,
    r: 0.28 + rand() * 0.22,
    ph: rand() * TAU
  }));

  const keywords = {
    positive: Array.isArray(analysis?.positiveWords) ? analysis.positiveWords.filter(Boolean).slice(0, 4) : [],
    negative: Array.isArray(analysis?.negativeWords) ? analysis.negativeWords.filter(Boolean).slice(0, 4) : []
  };

  const bands = variant === "fractured"
    ? Array.from({ length: 7 }, () => ({ y: rand() * 0.92, h: 0.015 + rand() * 0.06, amp: 12 + rand() * 46, speed: 0.6 + rand() * 1.6 }))
    : [];

  const off = document.createElement("canvas");
  off.width = BLUR_W;
  off.height = BLUR_H;

  const fx = fam ? makeFamilyFx(rand) : null;
  const famBands = fam && (fam.id === "burn-fracture" || fam.secondary === "burn-fracture")
    ? Array.from({ length: 3 + Math.round(fam.hints.fracture * 5) }, () => ({ y: 0.05 + rand() * 0.88, h: 0.012 + rand() * 0.035, amp: 6 + rand() * 26 * fam.hints.fracture, speed: 0.4 + rand() * 0.8 }))
    : [];

  // Background motion (Background Motion & Emotion Energy v1 — Burn Fracture only, experiment).
  // Only material/background layers use bgFlow; headline + accent keep the original time.
  const burnOK = Boolean(fam && fam.id === "burn-fracture" && (!fam.motion || fam.motion === "directional-rupture"));
  const famDefault = (fam && BG_MOTION_DEFAULT[fam.id]) || {};
  const allowed = (fam && BG_PATTERNS[fam.id]) || [];
  let bgPattern = famDefault.pattern || allowed[0] || "current";
  if (bgMotion?.pattern && allowed.includes(bgMotion.pattern)) bgPattern = bgMotion.pattern; // dev / A-B override
  if (fam?.id === "burn-fracture" && !burnOK) bgPattern = "streaks";
  const bgApplies = burnOK; // speed boost: Burn Fracture only (no extra multiplier for other families)
  const bgBoost = burnOK ? clamp(Number(bgMotion?.boost ?? famDefault.boost ?? 1) || 1, 0.5, 3) : 1;
  const bgFlow = burnOK ? clamp(v.flowSpeed * bgBoost, 0.1, 0.95) : v.flowSpeed;
  const rup = bgPattern === "rupture" ? makeRupture(mulberry32((seed ^ 0x5bd1e995) >>> 0), fam.hints) : null;
  const uneasy = bgPattern === "uneasy" ? makeUneasy(mulberry32((seed ^ 0x27d4eb2f) >>> 0), fam.hints) : null;
  const reveal = bgPattern === "revelation" ? makeRevelation(mulberry32((seed ^ 0x165667b1) >>> 0)) : null;

  // fonts: family renderer → Font Registry (with Noto fallback); legacy → original fonts
  const textParts = splitMessage(analysis?.text || "");
  const fonts = fam
    ? resolveArtworkFonts(fam.typo, { forceFallback: !registryFonts, headLines: textParts.head ? headlineLines(textParts.head) : [], rest: textParts.rest, override: fontOverride })
    : null;

  return {
    v,
    fam,
    fx,
    fontHead: fonts ? fonts.head : HEAD,
    fontRest: fonts ? fonts.rest : DISPLAY,
    headWeightFixed: fonts?.headWeight || null,
    restWeightFixed: fonts?.restWeight || null,
    restScale: fonts?.restScale || 1,
    headTune: fonts?.headTune || null,
    fontsKey: fonts ? `${fonts.headLoaded}-${fonts.restLoaded}` : "legacy",
    fontNotes: fonts?.notes || [],
    famBands,
    bgApplies,
    bgBoost,
    bgFlow,
    bgPattern,
    bgRatio: speedFactor({ flowSpeed: bgFlow }) / speedFactor(v),
    rup,
    uneasy,
    reveal,
    align: fam && (fam.typo === "balanced-air" || fam.typo === "sudden-reveal") ? "center" : "left",
    createdAt: typeof performance !== "undefined" ? performance.now() : 0,
    still: false,
    seed,
    label,
    title: String(title || "").trim().slice(0, 48),
    variant,
    bands,
    floatAmp: variant === "floating" ? 16 : 5,
    text: splitMessage(analysis?.text || ""),
    keywords,
    ribbons,
    strandSets,
    blobs,
    jitter: { hx: rand(), hy: rand(), stagger: rand(), arcRot: (rand() - 0.5) * 0.6 },
    off,
    layout: null
  };
}

// ---------- typography layout (computed once per scene) ----------
function setType(ctx, weight, size, family, spacingPx = 0) {
  ctx.font = `${weight} ${size}px ${family}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacingPx}px`;
}

function layoutText(ctx, scene) {
  const { v, text, jitter } = scene;
  const W = POSTER_W;
  const H = POSTER_H;
  const heads = text.head ? headlineLines(text.head) : [];
  const measureAt = (s, size, weight, family, em) => {
    setType(ctx, weight, size, family, em * size);
    return ctx.measureText(s).width;
  };

  const HF = scene.fontHead || HEAD;
  const RF = scene.fontRest || DISPLAY;
  const headWeight = scene.headWeightFixed || v.fontWeight;
  const tune = scene.headTune; // Art Direction (fontRegistry ART_DIRECTION / A-B override)
  const headEm = v.spacingEm + (tune?.trackingEm || 0);
  const headLH = tune?.lineHeight || 1.22;
  let baseHead = 300;
  let widest = 0;
  if (heads.length) {
    widest = Math.max(...heads.map((l) => measureAt(l, 100, headWeight, HF, headEm)));
    baseHead = clamp((W * 0.78 * 100) / Math.max(widest, 1), 96, 330);
  }
  baseHead = Math.min(baseHead, (H * 0.44) / Math.max(heads.length, 1) / headLH);
  const widthCap = widest ? (W * 0.84 * 100) / widest : Infinity; // a hero never grows wider than the frame

  const rs = scene.restScale || 1;
  const restBase = 76 * rs;
  const restWeight = scene.restWeightFixed || clamp(v.fontWeight - 50, 100, 900);
  const headTop = H * (0.12 + jitter.hy * 0.04);
  const WRAPS = [0.64, 0.72, 0.8]; // Adaptive Composition: re-wrap wider before shrinking anything

  // One layout attempt. allowShrink=false → only succeeds if everything fits at full size.
  const attempt = (hs, allowShrink) => {
    let headSize = hs;
    let restSize = restBase;
    let last = null;
    for (let pass = 0; pass < 12; pass++) {
      const headLineH = headSize * headLH;
      const restLineH = restSize * 1.32;
      const restTop = headTop + heads.length * headLineH + H * 0.025;
      for (const wrap of WRAPS) {
        let restLines = [];
        let cut = false;
        if (text.rest) {
          setType(ctx, restWeight, restSize, RF, v.spacingEm * restSize);
          restLines = wrapWords(text.rest, W * wrap, (str) => ctx.measureText(str).width);
          if (restLines.length > 5) {
            restLines = restLines.slice(0, 5);
            restLines[4] = restLines[4].replace(/\s*$/, "") + "…";
            cut = true;
          }
        }
        last = { headSize, restSize, headLineH, restLineH, restTop, restLines };
        if (!cut && restTop + restLines.length * restLineH <= H * 0.78) return last;
        if (!text.rest) break;
      }
      if (!allowShrink) return null;
      headSize *= 0.9;
      restSize = Math.max(44 * rs, restSize * 0.92);
    }
    return last;
  };

  // Hero Priority: try the largest hero (heroScale → 1.0) that fits without squeezing the accent
  const heroMax = tune?.heroScale || 1;
  let fit = null;
  let heroUsed = 1;
  for (let k = heroMax; k > 1.0001; k = Math.round((k - 0.05) * 100) / 100) {
    fit = attempt(Math.min(baseHead * k, Math.max(baseHead, widthCap)), false);
    if (fit) { heroUsed = k; break; }
  }
  if (!fit) fit = attempt(baseHead, true);
  const { headSize, restSize, headLineH, restLineH, restTop, restLines } = fit;

  // headline positions (left-anchored, seeded stagger, always inside frame)
  const headItems = heads.map((line, i) => {
    const w = measureAt(line, headSize, headWeight, HF, headEm);
    const maxX = W * 0.92 - w;
    const x = clamp(W * (0.09 + jitter.hx * 0.05) + i * W * jitter.stagger * 0.12, W * 0.07, Math.max(W * 0.07, maxX));
    return { line, x, top: headTop + i * headLineH, w };
  });

  // secondary lines: right-aligned, stepping right like the reference
  const restItems = restLines.map((line, i) => {
    const w = measureAt(line, restSize, restWeight, RF, v.spacingEm);
    const right = W * 0.9 - (restLines.length - 1 - i) * W * 0.035;
    const x = clamp(right - w, W * 0.08, W * 0.92 - w);
    return { line, x, top: restTop + i * restLineH, w };
  });

  if (scene.align === "center") {
    for (const it of headItems) it.x = (W - it.w) / 2;
    for (const it of restItems) it.x = (W - it.w) / 2;
  }

  // small full message (bottom-left)
  setType(ctx, 400, 23, SANS, 0.5);
  let small = wrapWords(text.full, W * 0.44, (s) => ctx.measureText(s).width);
  const maxSmall = scene.title ? 3 : 4;
  if (small.length > maxSmall) {
    small = small.slice(0, maxSmall);
    small[maxSmall - 1] += "…";
  }

  const headBlock = headItems.length
    ? {
        cx: headItems.reduce((a, it) => a + it.x + it.w / 2, 0) / headItems.length,
        cy: headTop + (heads.length * headLineH) / 2,
        w: Math.max(...headItems.map((it) => it.w)),
        h: heads.length * headLineH
      }
    : { cx: W / 2, cy: H * 0.35, w: W * 0.5, h: H * 0.2 };

  return { headSize, restSize, headWeight, restWeight, headEm, heroUsed, headItems, restItems, small, headBlock };
}

// ---------- aurora ----------
function drawRibbon(ctx, r, t, w, h, dist, alphaScale = 1) {
  const steps = 36;
  const top = [];
  const bot = [];
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const x = -0.25 * w + u * 1.5 * w;
    const ph = r.freq * u * TAU + r.phase + t * r.speed;
    const wob = Math.sin(ph * 2.3 + t * 1.3) * dist * r.amp * 0.9;
    const yc = (r.y + r.amp * Math.sin(ph) + wob) * h;
    const th = r.thick * h * (0.55 + 0.45 * Math.sin(ph * 0.7 + t * 0.5 + r.phase));
    top.push([x, yc - th / 2]);
    bot.push([x, yc + th / 2]);
  }
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(r.tilt + 0.06 * Math.sin(t * 0.3 + r.phase));
  ctx.translate(-w / 2, -h / 2);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  const a = r.alpha * alphaScale;
  g.addColorStop(0, rgba(r.c1, 0));
  g.addColorStop(0.3, rgba(r.c1, a));
  g.addColorStop(0.7, rgba(r.c2, a));
  g.addColorStop(1, rgba(r.c2, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(top[0][0], top[0][1]);
  for (const p of top) ctx.lineTo(p[0], p[1]);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStrands(ctx, set, t, v) {
  const r = set.ribbon;
  const W = POSTER_W;
  const H = POSTER_H;
  const steps = 48;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(r.tilt + 0.06 * Math.sin(t * 0.3 + r.phase));
  ctx.translate(-W / 2, -H / 2);
  ctx.lineWidth = 1.4;
  for (let k = 0; k < set.lines; k++) {
    const off = (k / (set.lines - 1) - 0.5) * set.spread;
    const c = mix(k % 2 ? r.c1 : r.c2, [255, 255, 255], 0.55);
    ctx.strokeStyle = rgba(c, 0.1 + 0.07 * Math.sin(k * 1.7 + t));
    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = -0.25 * W + u * 1.5 * W;
      const ph = r.freq * u * TAU + r.phase + t * r.speed;
      const wob = Math.sin(ph * 2.3 + t * 1.3) * v.distortion * r.amp * 0.9;
      const y = (r.y + off + r.amp * Math.sin(ph + off * 3) + wob) * H;
      s ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function centerline(r, t, W, H, dist, steps = 48) {
  const pts = [];
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const x = -0.25 * W + u * 1.5 * W;
    const ph = r.freq * u * TAU + r.phase + t * r.speed;
    const wob = Math.sin(ph * 2.3 + t * 1.3) * dist * r.amp * 0.9;
    pts.push([x, (r.y + r.amp * Math.sin(ph) + wob) * H]);
  }
  return pts;
}

// thin glowing light streaks riding two of the ribbons
function drawStreaks(ctx, scene, t) {
  const W = POSTER_W;
  const H = POSTER_H;
  const { v } = scene;
  scene.ribbons.slice(0, 2).forEach((r, i) => {
    const pts = centerline(r, t, W, H, v.distortion);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(r.tilt + 0.06 * Math.sin(t * 0.3 + r.phase));
    ctx.translate(-W / 2, -H / 2);
    const g = ctx.createLinearGradient(0, 0, W, 0);
    const c = mix(r.c2, [255, 255, 255], 0.6);
    g.addColorStop(0, rgba(c, 0));
    g.addColorStop(0.45 + 0.1 * Math.sin(t * 0.4 + i), rgba(c, 0.55));
    g.addColorStop(1, rgba(c, 0));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = rgba(r.c2, 0.9);
    ctx.shadowBlur = 18;
    ctx.beginPath();
    pts.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1] + 6) : ctx.moveTo(p[0], p[1] + 6)));
    ctx.stroke();
    ctx.restore();
  });
}

// horizontal slices of the artwork shifted sideways (Fractured mood visual)
function drawFracture(ctx, scene, t) {
  const m = ctx.getTransform();
  const sx = m.a;
  const W = POSTER_W * sx;
  const H = POSTER_H * sx;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  for (const b of scene.bands) {
    const y = b.y * H;
    const h = b.h * H;
    const dx = Math.sin(t * b.speed + b.y * 12) * b.amp * sx;
    ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(0, y, W, Math.max(1, sx));
  }
  ctx.restore();
}

function paintAurora(scene, t) {
  const { v, off, ribbons, blobs } = scene;
  const o = off.getContext("2d");
  const pal = v.palette;
  const dark = [10, 8, 24];
  const darkest = pal.reduce((a, c) => (luminance(c) < luminance(a) ? c : a), pal[0]);

  o.globalCompositeOperation = "source-over";
  o.filter = "none";
  const bg = o.createLinearGradient(0, 0, BLUR_W * 0.3, BLUR_H);
  bg.addColorStop(0, rgba(mix(darkest, dark, 0.62)));
  bg.addColorStop(1, rgba(mix(pal[pal.length - 1], dark, 0.82)));
  o.fillStyle = bg;
  o.fillRect(0, 0, BLUR_W, BLUR_H);

  if (filterSupported) o.filter = `blur(${(1.5 + v.blur * 0.16).toFixed(1)}px)`;
  o.globalCompositeOperation = "screen";
  for (const b of blobs) {
    const x = (b.x + 0.06 * Math.sin(t * 0.21 + b.ph)) * BLUR_W;
    const y = (b.y + 0.05 * Math.cos(t * 0.17 + b.ph)) * BLUR_H;
    const rad = b.r * BLUR_H;
    const g = o.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(b.c, 0.55));
    g.addColorStop(1, rgba(b.c, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, BLUR_W, BLUR_H);
  }
  for (const r of ribbons) drawRibbon(o, r, t, BLUR_W, BLUR_H, v.distortion);
  // luminous cores: a thinner, lighter copy of each ribbon
  for (const r of ribbons) {
    drawRibbon(o, { ...r, thick: r.thick * 0.32, c1: mix(r.c1, [255, 255, 255], 0.35), c2: mix(r.c2, [255, 255, 255], 0.35) }, t, BLUR_W, BLUR_H, v.distortion, 0.65);
  }
  o.filter = "none";
  o.globalCompositeOperation = "source-over";
}

// ---------- main frame ----------
export function drawPoster(ctx, scene, t) {
  const W = POSTER_W;
  const H = POSTER_H;
  const { v } = scene;
  const pal = v.palette;
  const light = pal.reduce((a, c) => (luminance(c) > luminance(a) ? c : a), pal[0]);
  if (!scene.layout) scene.layout = layoutText(ctx, scene);
  const L = scene.layout;
  if (scene.fam) return drawFamilyPoster(ctx, scene, t, L);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // 1. soft aurora (low-res + blur, scaled up)
  paintAurora(scene, t);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(scene.off, 0, 0, W, H);

  // 2. crisp silk strands
  ctx.globalCompositeOperation = "screen";
  for (const s of scene.strandSets) drawStrands(ctx, s, t, v);
  drawStreaks(ctx, scene, t);
  if (scene.bands.length) drawFracture(ctx, scene, t);

  // 3. thin arcs around the headline
  ctx.globalCompositeOperation = "source-over";
  const hb = L.headBlock;
  ctx.strokeStyle = "rgba(255,255,255,0.32)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(hb.cx, hb.cy, hb.w * 0.62 + 40, hb.h * 0.72 + 40, -0.22 + scene.jitter.arcRot + 0.04 * Math.sin(t * 0.2), 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(hb.cx + 30, hb.cy + 60, hb.w * 0.5 + 60, hb.h * 0.9 + 30, 0.35 + scene.jitter.arcRot, Math.PI * 0.1, Math.PI * 1.25);
  ctx.stroke();

  // 4. vignette + grain
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.45, H * 0.25, W * 0.5, H * 0.5, H * 0.8);
  vg.addColorStop(0, "rgba(8,6,20,0)");
  vg.addColorStop(1, "rgba(8,6,20,0.45)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = ctx.createPattern(getGrain(), "repeat");
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  // 5. headline (chromatic shimmer ghost + glowing main)
  const glow = rgba(mix(light, [255, 255, 255], 0.3), 0.55);
  for (let i = 0; i < L.headItems.length; i++) {
    const it = L.headItems[i];
    const fy = Math.sin(t * 0.5 + i * 1.3) * scene.floatAmp;
    const base = it.top + L.headSize * 1.0 + fy;
    setType(ctx, v.fontWeight, L.headSize, HEAD, v.spacingEm * L.headSize);
    ctx.textBaseline = "alphabetic";
    if (v.distortion > 0.01) {
      ctx.shadowBlur = 0;
      ctx.fillStyle = rgba(pal[1], 0.4);
      ctx.fillText(it.line, it.x + v.distortion * 30 * Math.sin(t * 0.9 + i), base + v.distortion * 12 * Math.cos(t * 0.7));
    }
    // soft dark halo so type stays legible on light palettes
    ctx.shadowColor = "rgba(14,9,34,0.55)";
    ctx.shadowBlur = 50;
    ctx.fillStyle = "rgba(14,9,34,0.22)";
    ctx.fillText(it.line, it.x, base);
    const fill = ctx.createLinearGradient(0, it.top, 0, it.top + L.headSize * 1.2);
    fill.addColorStop(0, "rgba(255,255,255,0.97)");
    fill.addColorStop(1, rgba(mix([255, 255, 255], light, 0.35), 0.92));
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10 + v.blur * 0.9;
    ctx.fillStyle = fill;
    ctx.fillText(it.line, it.x, base);
  }

  // 6. secondary lines (slanted)
  ctx.shadowBlur = 6 + v.blur * 0.4;
  setType(ctx, L.restWeight, L.restSize, DISPLAY, v.spacingEm * L.restSize);
  for (let i = 0; i < L.restItems.length; i++) {
    const it = L.restItems[i];
    const base = it.top + L.restSize * 1.02 + Math.sin(t * 0.45 + i) * scene.floatAmp * 0.6;
    ctx.save();
    ctx.translate(it.x, base);
    ctx.transform(1, 0, -0.16, 1, 0, 0);
    ctx.shadowColor = "rgba(14,9,34,0.5)";
    ctx.shadowBlur = 30;
    ctx.fillStyle = "rgba(14,9,34,0.2)";
    ctx.fillText(it.line, 0, 0);
    ctx.shadowColor = glow;
    ctx.shadowBlur = 6 + v.blur * 0.4;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(it.line, 0, 0);
    ctx.restore();
  }
  ctx.shadowBlur = 0;

  // 7. editorial marks
  drawEditorial(ctx, scene, L);
  ctx.restore();
}

function drawEditorial(ctx, scene, L) {
  const W = POSTER_W;
  const H = POSTER_H;
  const pad = 34;
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.textBaseline = "middle";

  // left vertical: EMOTYPE / 042
  ctx.save();
  ctx.translate(78, 110);
  ctx.rotate(Math.PI / 2);
  setType(ctx, 400, 17, LATIN, 6);
  ctx.fillText(`EMOTYPE  /  ${String(scene.seed % 1000).padStart(3, "0")}`, 0, 0);
  ctx.restore();
  ctx.fillRect(77, 400, 1.5, 70);

  // right vertical: style
  ctx.save();
  ctx.translate(W - 78, 110);
  ctx.rotate(Math.PI / 2);
  setType(ctx, 400, 15, LATIN, 6);
  const styleLabel = scene.fam ? scene.fam.name : scene.variant || "AURORA TYPOGRAPHY";
  ctx.fillText(`FLUID  ·  ${styleLabel.toUpperCase()}`, 0, 0);
  ctx.restore();

  // provenance label (top, honest)
  if (scene.label) {
    setType(ctx, 500, scene.label.includes("not an AI") ? 18 : 14, LATIN, 4);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText(scene.label.toUpperCase(), W - 120, 72);
    ctx.textAlign = "left";
  }

  // bottom-left: two clearly separated blocks — ARTWORK TITLE, then YOUR WORDS
  const lh = 34;
  const y0 = H - 92 - (L.small.length - 1) * lh; // first line of the user's words
  if (scene.title) {
    setType(ctx, 500, 13, LATIN, 4);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("ARTWORK TITLE · ชื่อผลงาน", 96, y0 - 150);
    setType(ctx, 500, 36, SANS, 1);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fillText(scene.title, 96, y0 - 108);
  }
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fillRect(96, y0 - 58, 46, 1.5);
  setType(ctx, 500, 13, LATIN, 4);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fillText("YOUR WORDS · ข้อความของคุณ", 96, y0 - 32);
  setType(ctx, 400, 23, SANS, 0.5);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  L.small.forEach((line, i) => ctx.fillText(line, 96, y0 + i * lh));

  // S-Sense keyword cues, bottom-right (only if the API returned any)
  const { positive, negative } = scene.keywords;
  if (positive.length || negative.length) {
    ctx.textAlign = "right";
    const x = W - 96;
    let y = H - 92;
    setType(ctx, 400, 22, SANS, 0.5);
    if (negative.length) {
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillText(negative.map((w) => `− ${w}`).join("   "), x, y);
      y -= 34;
    }
    if (positive.length) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(positive.map((w) => `+ ${w}`).join("   "), x, y);
      y -= 34;
    }
    setType(ctx, 500, 13, LATIN, 4);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("WORDS DETECTED BY S-SENSE", x, y - 2);
    ctx.textAlign = "left";
  }
  ctx.textBaseline = "alphabetic";
}

/** Render one still frame into any canvas (used for gallery thumbnails). */
export function renderStill(canvas, sceneInput, t = 4) {
  const scene = createScene(sceneInput);
  scene.still = true;
  const ctx = canvas.getContext("2d");
  const s = canvas.width / POSTER_W;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  drawPoster(ctx, scene, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// =====================================================================
//  Visual Family renderer (Visual Renderer Contract v3)
//  Reads data.visual.visualFamily / typographyPreset / renderHints /
//  secondaryFamily / blendMode. Never uses visual.style to choose.
//  Each family differs in SHAPE, TEXTURE and MOTION — not just colour.
// =====================================================================

export const FAMILY_INFO = {
  "solar-silk": { name: "Solar Silk", th: "ริ้วแสงอุ่นโปร่งเหมือนผ้าไหม ค่อย ๆ แผ่ขยายและลอยขึ้น" },
  "mist-dissolve": { name: "Mist Dissolve", th: "หมอกและชั้นสีจาง ๆ เคลื่อนช้า ค่อย ๆ ละลายหายไป" },
  "burn-fracture": { name: "Burn Fracture", th: "เส้นคมเหมือนความร้อนและการแตกตัว มีแรงปะทะไปทางเดียว" },
  "nervous-haze": { name: "Nervous Haze", th: "ขอบภาพไม่นิ่งและเงาครอบ ไหวเบา ๆ อย่างไม่สม่ำเสมอ" },
  "gentle-veil": { name: "Gentle Veil", th: "ม่านแสงบางและพื้นที่ว่าง หายใจเข้าออกช้า ๆ" },
  "granular-liquid": { name: "Granular Liquid", th: "เนื้อหยาบหนืดเป็นชั้น ไหลอย่างต้านทาน" },
  "radiant-bloom": { name: "Radiant Bloom", th: "แสงและอนุภาคแผ่ออกจากกลางเป็นชั้น แล้วค่อย ๆ จาง" },
  "forward-tension": { name: "Forward Tension", th: "ริ้วแสงมีทิศทาง ดึงเข้าหาจุดเดียวและเคลื่อนไปข้างหน้า" }
};

const FAMILY_TYPO = {
  "solar-silk": "airy-display",
  "mist-dissolve": "light-dissolving",
  "burn-fracture": "angular-tension",
  "nervous-haze": "controlled-offset",
  "gentle-veil": "balanced-air",
  "granular-liquid": "compressed-readable",
  "radiant-bloom": "sudden-reveal",
  "forward-tension": "purposeful-slant"
};
const TYPO_PRESETS = new Set(Object.values(FAMILY_TYPO));

const DEFAULT_HINTS = {
  "solar-silk": { grain: 0.15, fracture: 0, jitter: 0, veil: 0.45, spread: 0.75, anchor: 0.45, direction: 0.35 },
  "mist-dissolve": { grain: 0.2, fracture: 0, jitter: 0.05, veil: 0.8, spread: 0.35, anchor: 0.3, direction: 0.2 },
  "burn-fracture": { grain: 0.35, fracture: 0.7, jitter: 0.25, veil: 0.2, spread: 0.3, anchor: 0.6, direction: 0.7 },
  "nervous-haze": { grain: 0.3, fracture: 0.15, jitter: 0.5, veil: 0.5, spread: 0.3, anchor: 0.35, direction: 0.3 },
  "gentle-veil": { grain: 0.1, fracture: 0, jitter: 0, veil: 0.7, spread: 0.6, anchor: 0.5, direction: 0.15 },
  "granular-liquid": { grain: 0.7, fracture: 0.1, jitter: 0.1, veil: 0.3, spread: 0.3, anchor: 0.6, direction: 0.3 },
  "radiant-bloom": { grain: 0.15, fracture: 0.05, jitter: 0.05, veil: 0.4, spread: 0.85, anchor: 0.45, direction: 0.2 },
  "forward-tension": { grain: 0.2, fracture: 0.15, jitter: 0.05, veil: 0.3, spread: 0.45, anchor: 0.65, direction: 0.85 }
};

// how strongly the secondary family shows through (not CSS blend modes)
const BLEND_K = { "single-family": 0, "soft-crossfade": 0.25, "coherent-blend": 0.35, "dual-layer-contrast": 0.45 };

const REDUCE_MOTION =
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Parse data.visual for v3 fields. Returns null for v1/v2 or unknown families. */
export function parseFamily(visual = {}) {
  const id = String(visual?.visualFamily || "").trim();
  if (!FAMILY_INFO[id]) return null;
  const rawHints = visual.renderHints && typeof visual.renderHints === "object" ? visual.renderHints : {};
  const hints = { ...DEFAULT_HINTS[id] };
  for (const k of Object.keys(hints)) {
    if (Number.isFinite(Number(rawHints[k]))) hints[k] = clamp(Number(rawHints[k]), 0, 1);
  }
  if (REDUCE_MOTION) hints.jitter = 0;
  const tp = normalizePreset(String(visual.typographyPreset || ""));
  const typo = TYPO_PRESETS.has(tp) ? tp : FAMILY_TYPO[id];
  const secondary = FAMILY_INFO[visual.secondaryFamily] && visual.secondaryFamily !== id ? visual.secondaryFamily : "";
  const blend = String(visual.blendMode || "");
  const secondaryK = secondary ? (blend in BLEND_K ? BLEND_K[blend] : 0.3) : 0;
  return {
    id,
    name: String(visual.visualFamilyName || FAMILY_INFO[id].name),
    typo,
    hints,
    secondary,
    secondaryK,
    shader: String(visual.shaderPreset || ""),
    motion: String(visual.motionPreset || "")
  };
}

function applyTypographyPreset(v, fam) {
  let fw = v.fontWeight;
  let sp = v.spacingEm;
  switch (fam.typo) {
    case "airy-display": fw = clamp(fw - 50, 200, 500); sp = Math.max(sp, 0.06); break;
    case "light-dissolving": fw = clamp(Math.min(fw, 300), 150, 300); sp = Math.max(sp, 0.04); break;
    case "angular-tension": fw = clamp(Math.max(fw + 150, 520), 500, 800); sp = clamp(sp, 0, 0.03); break;
    case "controlled-offset": sp = Math.max(sp, 0.03); break;
    case "balanced-air": fw = clamp(fw, 250, 450); sp = Math.max(sp, 0.05); break;
    case "compressed-readable": fw = clamp(fw + 100, 400, 700); sp = 0; break;
    case "sudden-reveal": fw = clamp(fw + 50, 300, 600); break;
    case "purposeful-slant": fw = clamp(fw + 80, 400, 700); break;
  }
  fw += (fam.hints.anchor - 0.5) * 140; // anchor = typographic weight / stability
  v.fontWeight = clamp(Math.round(fw), 150, 850);
  v.spacingEm = clamp(sp, 0, 0.12);
}

function makeFamilyFx(rand) {
  return {
    dirAng: (rand() - 0.5) * 0.5,
    origin: { x: 0.12 + rand() * 0.2, y: 0.55 + rand() * 0.3 },
    vp: { x: 0.8 + rand() * 0.1, y: 0.32 + rand() * 0.16 },
    fog: Array.from({ length: 9 }, () => ({ x: rand(), y: rand(), r: 0.22 + rand() * 0.3, s: (0.4 + rand()) * (rand() < 0.5 ? -1 : 1), ph: rand() * TAU, c: Math.floor(rand() * 3) })),
    shards: Array.from({ length: 22 }, () => ({ ang: -0.9 + rand() * 1.5, len: 0.4 + rand() * 0.9, w: 0.3 + rand(), ph: rand() * TAU })),
    lines: Array.from({ length: 44 }, () => ({ off: rand(), y: rand(), len: rand(), w: rand(), ph: rand() * TAU })),
    particles: Array.from({ length: 170 }, () => ({ ang: rand() * TAU, off: rand(), sp: 0.5 + rand(), size: 1 + rand() * 2.4 })),
    veils: Array.from({ length: 6 }, (_, i) => ({ x: 0.1 + i * 0.16 + rand() * 0.05, w: 0.08 + rand() * 0.12, ph: rand() * TAU })),
    loops: Array.from({ length: 3 }, () => ({ r: 0.7 + rand() * 0.6, ph: rand() * TAU }))
  };
}

// small smooth "noise" (sum of sines) — no randomness per frame, so no flicker
const sn = (t, p) => Math.sin(t * 1.3 + p) * 0.6 + Math.sin(t * 2.1 + p * 1.7) * 0.3 + Math.sin(t * 3.7 + p * 2.3) * 0.1;
const wrap = (x, lo, hi) => lo + ((((x - lo) % (hi - lo)) + (hi - lo)) % (hi - lo));
const lightest = (pal) => pal.reduce((a, c) => (luminance(c) > luminance(a) ? c : a), pal[0]);
const darkest = (pal) => pal.reduce((a, c) => (luminance(c) < luminance(a) ? c : a), pal[0]);
const vivid = (pal) => pal.reduce((a, c) => (Math.max(...c) - Math.min(...c) > Math.max(...a) - Math.min(...a) ? c : a), pal[0]);

// ---------- Burn Fracture background: pressure → rupture → recoil/settle ----------
// Background Motion & Emotion Energy v1 (experiment). Seeded geometry, no per-frame
// randomness (no flicker). Only material layers move; the typography never shakes.
// Production background motion per family (team picks, 18 Nov 2026):
//   burn-fracture → rupture + background boost ×1.6 (boost applies to Burn Fracture only)
//   nervous-haze  → uneasy        radiant-bloom → revelation   (no speed multiplier)
// Families not listed keep their original motion. Any pattern in BG_PATTERNS can be forced with ?bgPattern=
// (applies only to the family that owns it), e.g. ?bgPattern=current to see the old Nervous / Radiant motion.
export const BG_MOTION_DEFAULT = {
  "burn-fracture": { boost: 1.6, pattern: "rupture" },
  "nervous-haze": { pattern: "uneasy" },
  "radiant-bloom": { pattern: "revelation" }
};
export const BG_PATTERNS = {
  "burn-fracture": ["streaks", "rupture"],
  "nervous-haze": ["current", "uneasy"],
  "radiant-bloom": ["current", "revelation"]
};
const RUPTURE_CYCLE = 4.2; // background-time units per cycle ≈ 6.7 s @ flow .40 · 4.6 s @ .64 · 3.8 s @ .80
const RUPTURE_AT = 0.58; // pressure builds 0 → .58, rupture hits, then recoil / settle until 1
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);

function makeRupture(rand, hints) {
  const fr = clamp(hints.fracture ?? 0.7, 0, 1);
  // three impact zones — each cycle ruptures a different one (asymmetric, never one centre)
  const eps = [
    { x: 0.16 + rand() * 0.22, y: 0.22 + rand() * 0.22 },
    { x: 0.58 + rand() * 0.26, y: 0.36 + rand() * 0.24 },
    { x: 0.22 + rand() * 0.36, y: 0.66 + rand() * 0.2 }
  ];
  const cracks = [];
  const nCracks = Math.round(9 + fr * 9);
  for (let i = 0; i < nCracks; i++) {
    const ep = i % 3;
    let x = eps[ep].x + (rand() - 0.5) * 0.12;
    let y = eps[ep].y + (rand() - 0.5) * 0.1;
    let a = rand() * TAU;
    const pts = [[x, y]];
    const segs = 5 + Math.floor(rand() * 5);
    for (let j = 0; j < segs; j++) {
      a += (rand() - 0.5) * 1.2;
      const len = 0.025 + rand() * 0.06;
      x += Math.cos(a) * len * 0.75;
      y += Math.sin(a) * len;
      pts.push([x, y]);
    }
    cracks.push({ ep, pts, w: 1.4 + rand() * 2.6 });
    if (rand() < 0.55) {
      // short branch from a middle point
      const m = pts[1 + Math.floor(rand() * (pts.length - 2))];
      let bx = m[0], by = m[1], ba = a + (rand() < 0.5 ? 1 : -1) * (0.7 + rand() * 0.8);
      const bpts = [[bx, by]];
      for (let j = 0; j < 3; j++) {
        ba += (rand() - 0.5) * 0.9;
        const len = 0.02 + rand() * 0.04;
        bx += Math.cos(ba) * len * 0.75;
        by += Math.sin(ba) * len;
        bpts.push([bx, by]);
      }
      cracks.push({ ep, pts: bpts, w: 1.0 + rand() * 1.6 });
    }
  }
  // fragments: angular pieces sheared off along the cracks at impact
  const frags = [];
  const nFrags = Math.round(12 + fr * 16);
  for (let i = 0; i < nFrags; i++) {
    const c = cracks[Math.floor(rand() * cracks.length)];
    const k = Math.floor(rand() * (c.pts.length - 1));
    const [x0, y0] = c.pts[k];
    const [x1, y1] = c.pts[k + 1];
    const ang = Math.atan2(y1 - y0, x1 - x0);
    const side = rand() < 0.5 ? -1 : 1;
    const size = 0.02 + rand() * 0.05;
    const n = 3 + Math.floor(rand() * 2);
    const poly = Array.from({ length: n }, (_, j) => {
      const aa = (j / n) * TAU + rand() * 0.8;
      const rr = size * (0.5 + rand() * 0.7);
      return [Math.cos(aa) * rr * 0.75, Math.sin(aa) * rr];
    });
    const shear = (0.018 + rand() * 0.06) * (0.6 + fr);
    frags.push({
      ep: c.ep,
      x: (x0 + x1) / 2 - Math.sin(ang) * size * side,
      y: (y0 + y1) / 2 + Math.cos(ang) * size * side,
      poly,
      dx: (-Math.sin(ang) * side + Math.cos(ang) * (rand() - 0.3)) * shear,
      dy: (Math.cos(ang) * side + Math.sin(ang) * (rand() - 0.3)) * shear,
      rot: (rand() - 0.5) * 0.5
    });
  }
  // compressed strata: hard short lines (no comet tails), shear sideways at impact
  const strata = Array.from({ length: 34 }, (_, i) => ({ y: rand(), x: rand() * 1.1 - 0.05, len: 0.05 + rand() * 0.26, band: i % 2 ? 1 : -1, w: 0.6 + rand() * 1.4 }));
  return { eps, cracks, frags, strata };
}

/** Phase of the current cycle → pressure / impulse / residue. */
function ruptureState(tb, s) {
  const pos = s.still ? 0.76 : tb / RUPTURE_CYCLE + 0.76; // t = 0 starts in the settled residue → stills read as Burn Fracture
  const cycle = Math.floor(pos);
  const u = pos - cycle;
  const pressure = u < RUPTURE_AT ? Math.pow(u / RUPTURE_AT, 2) : 0;
  let impulse = 0; // signed: hit → one damped recoil
  let released = 0; // 0 → 1 once the rupture happened (fragments stay displaced = debris)
  if (u >= RUPTURE_AT) {
    const x = (u - RUPTURE_AT) / (1 - RUPTURE_AT);
    const hit = clamp(x / 0.08, 0, 1);
    impulse = x < 0.08 ? easeOut(hit) : Math.exp(-(x - 0.08) * 7) * Math.cos((x - 0.08) * 9);
    released = easeOut(x / 0.12);
  }
  const ep = ((cycle % 3) + 3) % 3;
  return { u, cycle, ep, prevEp: (ep + 2) % 3, pressure, impulse, released, settle: u >= RUPTURE_AT ? (u - RUPTURE_AT) / (1 - RUPTURE_AT) : 0 };
}

function softRupture(o, s, t, w, h, hot) {
  const R = s.rs;
  const e = s.rup.eps[R.ep];
  const pv = s.rup.eps[R.prevEp];
  const blob = (x, y, rad, a) => {
    const g = o.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(mix(hot, [255, 240, 220], 0.2), a));
    g.addColorStop(0.5, rgba(hot, a * 0.5));
    g.addColorStop(1, rgba(hot, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
  };
  // heat gathers and tightens at the zone under pressure, bursts outward at impact, then cools
  const hit = Math.max(0, R.impulse);
  const radius = h * (0.34 - 0.07 * R.pressure + 0.22 * hit);
  blob(e.x * w, e.y * h, radius, 0.5 + 0.4 * R.pressure + 0.3 * hit);
  // the previous zone keeps cooling embers
  blob(pv.x * w, pv.y * h, h * 0.3, 0.35 * (1 - R.u * 0.6));
  // slow base heat so the field never goes dead
  blob((0.5 + 0.08 * Math.sin(t * 0.3)) * w, 0.62 * h, h * 0.42, 0.28);
}

function crispRupture(ctx, s, hot) {
  const W = POSTER_W;
  const H = POSTER_H;
  const R = s.rs;
  const hn = s.fam.hints;
  const { eps, cracks, frags, strata } = s.rup;
  const e = eps[R.ep];
  const jit = clamp(hn.jitter ?? 0.25, 0, 1);
  ctx.globalCompositeOperation = "screen";
  ctx.lineCap = "round";
  ctx.lineJoin = "miter";

  // 1. strata: squeezed toward the impact line while pressure builds, sheared sideways at impact
  for (const st of strata) {
    const y = (e.y + (st.y - e.y) * (1 - 0.14 * R.pressure)) * H;
    const shear = R.impulse * st.band * (26 + 40 * (hn.fracture ?? 0.7)) * (1 + jit * 0.4 * Math.sin(st.y * 40));
    const x = st.x * W + shear;
    ctx.strokeStyle = rgba(hot, 0.12 + 0.16 * R.pressure + 0.2 * Math.abs(R.impulse));
    ctx.lineWidth = st.w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + st.len * W, y + st.len * W * 0.03);
    ctx.stroke();
  }

  // 2. cracks: grow with pressure in the active zone, snap fully open at impact, then stay as residue
  const path = (pts, upto) => {
    ctx.beginPath();
    const n = pts.length - 1;
    const full = Math.floor(upto * n);
    ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
    for (let i = 1; i <= full; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
    const f = upto * n - full;
    if (full < n && f > 0) {
      const [ax, ay] = pts[full];
      const [bx, by] = pts[full + 1];
      ctx.lineTo((ax + (bx - ax) * f) * W, (ay + (by - ay) * f) * H);
    }
    ctx.stroke();
  };
  for (const c of cracks) {
    let grow = 1;
    let a = 0.1; // dormant cracks = faint texture
    if (c.ep === R.ep) {
      grow = R.u < RUPTURE_AT ? 0.15 + 0.7 * R.pressure : 1;
      a = R.u < RUPTURE_AT ? 0.25 + 0.5 * R.pressure : 0.4 + 0.55 * Math.max(0, R.impulse) + 0.25 * (1 - R.settle);
    } else if (c.ep === R.prevEp) {
      a = 0.12 + 0.28 * (1 - R.u); // last impact cools down
    }
    a = Math.min(a, 0.95);
    ctx.shadowColor = rgba(hot, a * 0.9); // hot glowing seam, not a comet tail
    ctx.shadowBlur = 6 + 14 * a;
    ctx.strokeStyle = rgba(hot, a);
    ctx.lineWidth = c.w * (c.ep === R.ep ? 1 + 0.8 * Math.max(0, R.impulse) : 1);
    path(c.pts, grow);
  }

  ctx.shadowBlur = 0;
  // 3. fragments: sheared off at impact with one recoil, then left as debris
  for (const f of frags) {
    let a, d, rot;
    if (f.ep === R.ep && R.u >= RUPTURE_AT) {
      d = R.released + 0.35 * R.impulse * (R.settle > 0.08 ? 1 : 0);
      a = 0.8 * (1 - R.settle * 0.65);
      rot = f.rot * d;
    } else if (f.ep === R.prevEp) {
      d = 1.0;
      a = 0.25 * (1 - R.u);
      rot = f.rot;
    } else continue;
    const cx = (f.x + f.dx * d) * W;
    const cy = (f.y + f.dy * d) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    f.poly.forEach(([px, py], i) => (i ? ctx.lineTo(px * W, py * H) : ctx.moveTo(px * W, py * H)));
    ctx.closePath();
    ctx.fillStyle = rgba(hot, a * 0.3);
    ctx.fill();
    ctx.strokeStyle = rgba(hot, a);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // 4. local heat at the impact point (no full-screen flash, once per cycle)
  const hit = Math.max(0, R.impulse);
  if (hit > 0.01) {
    const g = ctx.createRadialGradient(e.x * W, e.y * H, 0, e.x * W, e.y * H, H * 0.22);
    g.addColorStop(0, rgba(hot, 0.22 * hit));
    g.addColorStop(1, rgba(hot, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // 5. shear bands: the background tears sideways only at impact (no constant wobble)
  if (s.famBands.length && Math.abs(R.impulse) > 0.01) {
    const bands = s.famBands.map((b, i) => ({ ...b, amp: b.amp * 2.2 * (i % 2 ? -1 : 1) * (1 + jit * 0.5) }));
    drawShearBands(ctx, bands, R.impulse);
  }
}

function drawShearBands(ctx, bands, impulse) {
  const m = ctx.getTransform();
  const sx = m.a;
  const W = POSTER_W * sx;
  const H = POSTER_H * sx;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  for (const b of bands) {
    const y = b.y * H;
    const h = b.h * H;
    const dx = impulse * b.amp * sx;
    ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h);
    ctx.fillStyle = `rgba(255,235,220,${(0.18 * Math.abs(impulse)).toFixed(3)})`;
    ctx.fillRect(0, y, W, Math.max(1, sx));
  }
  ctx.restore();
}

// ---------- Nervous Haze background (A/B 1, experiment): "uneasy" ----------
// Same rings / haze, but disturbed by seeded tremor events at UNEVEN intervals:
// a quick local dent or bulge, then a slow, hesitant recovery; the centre shifts and holds.
function makeUneasy(rand, hints) {
  const j = clamp(hints.jitter ?? 0.5, 0, 1);
  const events = [];
  let te = 0.4;
  for (let i = 0; i < 11; i++) {
    events.push({
      t: te,
      loop: Math.floor(rand() * 3),
      a: rand() * TAU,
      width: 0.35 + rand() * 0.6,
      amp: (rand() < 0.5 ? -1 : 1) * (0.07 + rand() * 0.1) * (0.5 + j),
      rec: 0.9 + rand() * 1.6, // slow, uneven recovery
      cx: (rand() - 0.5) * 0.05 * (0.4 + j),
      cy: (rand() - 0.5) * 0.04 * (0.4 + j),
      gx: 0.2 + rand() * 0.6,
      gy: 0.2 + rand() * 0.6
    });
    // uneven gaps: mostly 0.8–2.6, sometimes a stutter right after (0.25–0.45)
    te += rand() < 0.25 ? 0.25 + rand() * 0.2 : 0.8 + rand() * 1.8;
  }
  return { events, period: te + 0.6 };
}
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
function uneasyState(t, s) {
  const U = s.uneasy;
  const tt = s.still ? U.events[3].t + 0.35 : wrap(t, 0, U.period);
  const act = [];
  for (const e of U.events) {
    for (const off of [0, -U.period]) {
      const dt = tt - (e.t + off);
      if (dt < 0 || dt > e.rec * 2.2) continue;
      const env = dt < 0.1 ? easeOut(dt / 0.1) : Math.exp(-((dt - 0.1) / e.rec) * 2.6);
      act.push({ e, env, dt });
    }
  }
  // centre: jumps quickly toward the latest event's offset, then holds (hesitation)
  let cx = 0, cy = 0;
  const done = U.events.filter((e) => e.t <= tt);
  if (done.length) {
    const cur = done[done.length - 1];
    const prev = done[done.length - 2] || { cx: 0, cy: 0 };
    const m = easeOut((tt - cur.t) / 0.45);
    cx = prev.cx + (cur.cx - prev.cx) * m;
    cy = prev.cy + (cur.cy - prev.cy) * m;
  }
  // uneven tempo for the base wobble
  const warp = t + 0.45 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1.7);
  return { act, cx, cy, warp };
}
function softUneasy(o, s, t, w, h) {
  const pal = s.v.palette;
  const j = s.fam.hints.jitter;
  const S = (s.us = uneasyState(t, s));
  for (const b of s.fx.fog.slice(0, 6)) {
    const x = (b.x + S.cx + j * 0.03 * sn(S.warp * 0.8, b.ph)) * w;
    const y = (b.y + S.cy + j * 0.03 * sn(S.warp * 0.7, b.ph + 2)) * h;
    const rad = b.r * h * (0.75 + 0.12 * sn(S.warp * 0.5, b.ph + 4));
    const c = mix(pal[b.c % pal.length], [40, 36, 60], 0.3);
    const g = o.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(c, 0.38));
    g.addColorStop(1, rgba(c, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
  }
  // vignette boundary: pinched locally by each tremor, recovering unevenly
  o.fillStyle = rgba([8, 6, 18], 0.78);
  o.beginPath();
  o.rect(-20, -20, w + 40, h + 40);
  const n = 64;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    let r = 1 + 0.08 * sn(S.warp * 0.6 + i * 0.4, i) * (0.4 + j);
    for (const { e, env } of S.act) r -= Math.abs(e.amp) * 1.4 * env * Math.exp(-Math.pow(angDiff(a, e.a) / e.width, 2));
    const x = w / 2 + S.cx * w + Math.cos(a) * w * 0.4 * r;
    const y = h / 2 + S.cy * h + Math.sin(a) * h * 0.37 * r;
    i ? o.lineTo(x, y) : o.moveTo(x, y);
  }
  o.closePath();
  o.fill("evenodd");
}
function crispUneasy(ctx, s, t) {
  const W = POSTER_W;
  const H = POSTER_H;
  const j = s.fam.hints.jitter;
  const S = s.us || uneasyState(t, s);
  const cx = W / 2 + S.cx * W;
  const cy = H * 0.4 + S.cy * H;
  ctx.globalCompositeOperation = "screen";
  s.fx.loops.forEach((lp, li) => {
    let shake = 0;
    for (const { e, env } of S.act) shake = Math.max(shake, env * (e.loop === li ? 1 : 0.45));
    ctx.strokeStyle = `rgba(255,255,255,${0.2 + 0.14 * shake})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      let d = (0.02 + j * 0.05) * sn(S.warp * 0.9 + a * 3, lp.ph + li);
      for (const { e, env } of S.act) {
        const wgt = e.loop === li ? 1 : 0.45;
        const g = Math.exp(-Math.pow(angDiff(a, e.a) / e.width, 2));
        d += e.amp * env * wgt * g; // dent / bulge
        d += 0.012 * env * wgt * g * Math.sin(a * 23 + e.a * 5); // small ragged edge right at the tremor
      }
      const r = H * 0.22 * lp.r * (1 + d);
      const x = cx + Math.cos(a) * r * 1.1;
      const y = cy + Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  });
  // local grain ripple at each tremor: a soft-edged patch of moving grain (no full-frame shake, no flash)
  const blot = getGrainBlot();
  for (const { e, env, dt } of S.act) {
    if (env < 0.03) continue;
    const R = H * (0.1 + 0.08 * env);
    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = 0.55 * env;
    const sx = Math.sin(dt * 9 + e.a * 7) * 5 * env; // ripple
    ctx.drawImage(blot, e.gx * W - R * 1.2 + sx, e.gy * H - R, R * 2.4, R * 2);
    ctx.restore();
  }
}
let grainBlot = null;
function getGrainBlot() {
  if (grainBlot) return grainBlot;
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = g.createPattern(getGrain(), "repeat");
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = "destination-in";
  const m = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  m.addColorStop(0, "rgba(0,0,0,1)");
  m.addColorStop(0.6, "rgba(0,0,0,0.6)");
  m.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = m;
  g.fillRect(0, 0, 256, 256);
  grainBlot = c;
  return c;
}

// ---------- Radiant Bloom background (A/B 2, experiment): "revelation" ----------
// short charge → fast release of light + particles → slow fade → rest. Origin varies per cycle.
const REVEAL_CYCLE = 4.6; // bg-time units ≈ 7.3 s at flowSpeed .40
function makeRevelation(rand) {
  const origins = [
    { x: 0.5, y: 0.44 },
    { x: 0.36 + rand() * 0.06, y: 0.54 + rand() * 0.06 },
    { x: 0.6 + rand() * 0.06, y: 0.34 + rand() * 0.06 }
  ];
  const parts = Array.from({ length: 150 }, () => ({ ang: rand() * TAU, sp: 0.35 + rand() * 0.9, size: 1 + rand() * 2.6, tw: rand() * TAU }));
  return { origins, parts };
}
function revealState(t, s) {
  const pos = s.still ? 0.4 : t / REVEAL_CYCLE + 0.4; // stills show the opened bloom
  const cycle = Math.floor(pos);
  const u = pos - cycle;
  const charge = u < 0.22 ? Math.pow(u / 0.22, 2) : 0;
  const rel = u >= 0.22 ? clamp((u - 0.22) / 0.53, 0, 1) : 0; // 0 → 1 over release + fade
  const burst = u >= 0.22 ? easeOut((u - 0.22) / 0.08) * Math.exp(-Math.max(0, u - 0.3) * 6) : 0; // the "wow" moment
  const o = s.reveal.origins[((cycle % 3) + 3) % 3];
  return { u, charge, rel, burst, o, rest: u >= 0.75 ? (u - 0.75) / 0.25 : 0 };
}
function softRevelation(o, s, t, w, h) {
  const pal = s.v.palette;
  const sp = s.fam.hints.spread;
  const R = (s.rv = revealState(t, s));
  const core = lightest(pal);
  const cx = R.o.x * w;
  const cy = R.o.y * h;
  // charge: the light gathers and tightens · burst: opens wide · fade/rest: settles low
  const rad = h * (0.28 - 0.08 * R.charge + 0.24 * R.burst + 0.06 * (1 - R.rel) * (R.u >= 0.22 ? 1 : 0));
  const a = 0.38 + 0.4 * R.charge + 0.35 * R.burst;
  const g = o.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0, rgba(mix(core, [255, 255, 255], 0.3), Math.min(0.95, a)));
  g.addColorStop(1, rgba(core, 0));
  o.fillStyle = g;
  o.fillRect(0, 0, w, h);
  // one soft shockwave per release
  if (R.u >= 0.22) {
    const p = easeOut((R.u - 0.22) / 0.4);
    o.strokeStyle = rgba(pal[1 % pal.length], (1 - p) * 0.55);
    o.lineWidth = 16 * (1 - p) + 3;
    o.beginPath();
    o.arc(cx, cy, p * h * (0.45 + sp * 0.5), 0, TAU);
    o.stroke();
  }
}
function crispRevelation(ctx, s, t) {
  const W = POSTER_W;
  const H = POSTER_H;
  const pal = s.v.palette;
  const sp = s.fam.hints.spread;
  const R = s.rv || revealState(t, s);
  const cx = R.o.x * W;
  const cy = R.o.y * H;
  const reach = H * (0.38 + sp * 0.4);
  const col = mix(lightest(pal), [255, 255, 255], 0.4);
  ctx.globalCompositeOperation = "screen";
  const n = Math.round(80 + sp * 70);
  for (const p of s.reveal.parts.slice(0, n)) {
    let r, a;
    if (R.u < 0.22) {
      // charge: a few sparks pulled inward
      r = reach * 0.32 * (1 - R.charge) * p.sp;
      a = 0.25 * R.charge;
    } else if (R.u < 0.75) {
      // release: fast ease-out travel, then drift and fade
      r = reach * (0.03 + easeOut(R.rel * 1.6) * p.sp);
      a = 0.9 * Math.pow(1 - R.rel, 1.2);
    } else {
      // rest: only a few slow embers stay (no blinking)
      r = reach * (0.03 + p.sp) * 1.02;
      a = 0.08 * (1 - R.rest) * (0.5 + 0.5 * Math.sin(p.tw + t * 0.4));
    }
    if (a < 0.01) continue;
    ctx.fillStyle = rgba(col, a);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(p.ang) * r, cy + Math.sin(p.ang) * r * 0.95, p.size * (1.25 - R.rel * 0.5), 0, TAU);
    ctx.fill();
  }
  // crisp shock ring right at the burst
  if (R.burst > 0.02) {
    const pr = easeOut((R.u - 0.22) / 0.3);
    ctx.strokeStyle = rgba(col, 0.5 * R.burst);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, pr * reach * 0.9, 0, TAU);
    ctx.stroke();
  }
}

// ---------- soft layers (low-res offscreen, blurred) ----------
const SOFT = {
  "solar-silk"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const hn = s.fam.hints;
    const warm = lightest(pal);
    const cx = w * 0.5;
    const cy = h * (0.84 - 0.04 * Math.sin(t * 0.3));
    const R = h * (0.42 + hn.spread * 0.42) * (1 + 0.06 * Math.sin(t * 0.4));
    const g = o.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, rgba(mix(warm, [255, 255, 255], 0.2), 0.75 * k));
    g.addColorStop(1, rgba(warm, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
    for (const r of s.ribbons) {
      const rr = { ...r, y: wrap(r.y - t * 0.014 * (0.5 + Math.abs(r.speed)), -0.15, 1.15), thick: r.thick * (1.05 + hn.spread * 0.45) };
      drawRibbon(o, rr, t * 0.6, w, h, s.v.distortion * 0.5, 0.9 * k);
    }
  },
  "mist-dissolve"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const veil = s.fam.hints.veil;
    for (const b of s.fx.fog) {
      const x = wrap(b.x + t * 0.009 * b.s, -0.3, 1.3) * w;
      const y = (b.y + 0.03 * Math.sin(t * 0.2 + b.ph)) * h;
      const rad = b.r * h * (0.8 + veil * 0.5);
      const a = (0.26 + 0.16 * Math.sin(t * 0.22 + b.ph)) * k;
      const c = mix(pal[b.c % pal.length], [150, 150, 168], 0.35);
      const g = o.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(c, a));
      g.addColorStop(1, rgba(c, 0));
      o.fillStyle = g;
      o.fillRect(0, 0, w, h);
    }
  },
  "burn-fracture"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const hot = vivid(pal);
    const dir = s.fam.hints.direction;
    if (s.rs && k >= 1) return softRupture(o, s, t, w, h, hot);
    for (let i = 0; i < 2; i++) {
      const x = wrap(0.15 + i * 0.5 + t * 0.02 * (0.3 + dir), -0.2, 1.2) * w;
      const y = (s.fx.origin.y - i * 0.25 + 0.04 * Math.sin(t * 0.5 + i)) * h;
      const R = h * (0.32 + 0.06 * Math.sin(t * 0.6 + i * 2));
      const g = o.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, rgba(mix(hot, [255, 240, 220], 0.35), 0.75 * k));
      g.addColorStop(0.5, rgba(hot, 0.35 * k));
      g.addColorStop(1, rgba(hot, 0));
      o.fillStyle = g;
      o.fillRect(0, 0, w, h);
    }
  },
  "nervous-haze"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const j = s.fam.hints.jitter;
    if (s.uneasy && k >= 1) return softUneasy(o, s, t, w, h);
    for (const b of s.fx.fog.slice(0, 6)) {
      const x = (b.x + j * 0.03 * sn(t * 0.8, b.ph)) * w;
      const y = (b.y + j * 0.03 * sn(t * 0.7, b.ph + 2)) * h;
      const rad = b.r * h * (0.75 + 0.12 * sn(t * 0.5, b.ph + 4));
      const c = mix(pal[b.c % pal.length], [40, 36, 60], 0.3);
      const g = o.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(c, 0.38 * k));
      g.addColorStop(1, rgba(c, 0));
      o.fillStyle = g;
      o.fillRect(0, 0, w, h);
    }
    // uneven, slowly shifting vignette boundary
    o.fillStyle = rgba([8, 6, 18], 0.75 * k);
    o.beginPath();
    o.rect(-20, -20, w + 40, h + 40);
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const r = 1 + 0.11 * sn(t * 0.6 + i * 0.4, i) * (0.4 + j);
      const x = w / 2 + Math.cos(a) * w * 0.4 * r;
      const y = h / 2 + Math.sin(a) * h * 0.37 * r;
      i ? o.lineTo(x, y) : o.moveTo(x, y);
    }
    o.closePath();
    o.fill("evenodd");
  },
  "gentle-veil"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const breath = 0.85 + 0.15 * Math.sin(t * 0.5);
    const glow = lightest(pal);
    const g0 = o.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, h * (0.3 + s.fam.hints.spread * 0.2) * breath);
    g0.addColorStop(0, rgba(glow, 0.4 * k));
    g0.addColorStop(1, rgba(glow, 0));
    o.fillStyle = g0;
    o.fillRect(0, 0, w, h);
    s.fx.veils.forEach((vl, i) => {
      const x = (vl.x + 0.02 * Math.sin(t * 0.15 + vl.ph)) * w;
      const ww = vl.w * w * (0.9 + 0.12 * Math.sin(t * 0.5 + vl.ph));
      const c = pal[i % pal.length];
      const g = o.createLinearGradient(x - ww, 0, x + ww, 0);
      g.addColorStop(0, rgba(c, 0));
      g.addColorStop(0.5, rgba(mix(c, [255, 255, 255], 0.25), 0.32 * k * breath));
      g.addColorStop(1, rgba(c, 0));
      o.fillStyle = g;
      o.fillRect(x - ww, h * 0.06, ww * 2, h * 0.88);
    });
  },
  "granular-liquid"(o, s, t, k, w, h) {
    for (const r of s.ribbons.slice(0, 4)) {
      const rr = { ...r, thick: r.thick * 2.1, amp: r.amp * 0.7, c1: mix(r.c1, [20, 16, 30], 0.2), c2: mix(r.c2, [20, 16, 30], 0.2) };
      drawRibbon(o, rr, t * 0.35, w, h, s.v.distortion * 0.4, 0.85 * k);
    }
  },
  "radiant-bloom"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const sp = s.fam.hints.spread;
    if (s.reveal && k >= 1) return softRevelation(o, s, t, w, h);
    const cx = w / 2;
    const cy = h * 0.45;
    const core = lightest(pal);
    const g = o.createRadialGradient(cx, cy, 0, cx, cy, h * 0.35);
    g.addColorStop(0, rgba(mix(core, [255, 255, 255], 0.3), 0.7 * k));
    g.addColorStop(1, rgba(core, 0));
    o.fillStyle = g;
    o.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const p = (t * 0.09 + i / 4) % 1;
      o.strokeStyle = rgba(pal[i % pal.length], (1 - p) * 0.45 * k);
      o.lineWidth = 14 * (1 - p) + 4;
      o.beginPath();
      o.arc(cx, cy, p * h * (0.45 + sp * 0.5), 0, TAU);
      o.stroke();
    }
  },
  "forward-tension"(o, s, t, k, w, h) {
    const pal = s.v.palette;
    const vp = s.fx.vp;
    for (let i = 0; i < 5; i++) {
      const y1 = (i / 5) * h * 1.2 - h * 0.1;
      const y2 = y1 + h * 0.14;
      const c = pal[i % pal.length];
      const g = o.createLinearGradient(0, 0, vp.x * w, 0);
      g.addColorStop(0, rgba(c, 0.5 * k));
      g.addColorStop(1, rgba(c, 0.04 * k));
      o.fillStyle = g;
      o.beginPath();
      o.moveTo(-w * 0.1, y1);
      o.lineTo(vp.x * w, vp.y * h - 3);
      o.lineTo(vp.x * w, vp.y * h + 3);
      o.lineTo(-w * 0.1, y2);
      o.closePath();
      o.fill();
    }
  }
};

// ---------- crisp layers (full resolution) ----------
const CRISP = {
  "solar-silk"(ctx, s, t, k) {
    ctx.globalAlpha = k;
    ctx.globalCompositeOperation = "screen";
    for (const set of s.strandSets) drawStrands(ctx, set, t * 0.6, s.v);
    drawStreaks(ctx, s, t * 0.6);
  },
  "mist-dissolve"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    ctx.globalCompositeOperation = "screen";
    for (let y = wrap(t * 5, 0, 10); y < H; y += 10) {
      ctx.fillStyle = `rgba(255,255,255,${(0.025 + 0.025 * Math.sin(y * 0.008 + t * 0.3)) * k})`;
      ctx.fillRect(0, y, W, 1);
    }
  },
  "burn-fracture"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const hn = s.fam.hints;
    const pal = s.v.palette;
    const hot = mix(vivid(pal), [255, 245, 230], 0.45);
    if (s.rs && k >= 1) return crispRupture(ctx, s, hot);
    ctx.globalCompositeOperation = "screen";
    // directional streaks (pressure in one direction)
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(s.fx.dirAng);
    const nLines = Math.round(16 + hn.direction * 24);
    for (const l of s.fx.lines.slice(0, nLines)) {
      const x = wrap(l.off + t * 0.11 * (0.4 + hn.direction), 0, 1) * W * 1.8 - W * 0.9;
      const y = (l.y - 0.5) * H * 1.3;
      const len = W * (0.12 + l.len * 0.32);
      const g = ctx.createLinearGradient(x, 0, x + len, 0);
      g.addColorStop(0, rgba(hot, 0));
      g.addColorStop(0.8, rgba(hot, 0.5 * k));
      g.addColorStop(1, rgba(hot, 0));
      ctx.strokeStyle = g;
      ctx.lineWidth = 1 + l.w * 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y + len * 0.04);
      ctx.stroke();
    }
    ctx.restore();
    // angular shards from a rupture point
    const ox = s.fx.origin.x * W;
    const oy = s.fx.origin.y * H;
    const nShards = Math.round(5 + hn.fracture * 15);
    for (const sh of s.fx.shards.slice(0, nShards)) {
      const pressure = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(t * 0.7 + sh.ph));
      const len = sh.len * H * 0.5 * pressure;
      const a = sh.ang + s.fx.dirAng;
      const tx = ox + Math.cos(a) * len;
      const ty = oy + Math.sin(a) * len;
      const bw = sh.w * 12;
      const px = -Math.sin(a) * bw;
      const py = Math.cos(a) * bw;
      ctx.beginPath();
      ctx.moveTo(ox + px, oy + py);
      ctx.lineTo(tx, ty);
      ctx.lineTo(ox - px, oy - py);
      ctx.closePath();
      ctx.fillStyle = rgba(hot, 0.06 * k);
      ctx.fill();
      ctx.strokeStyle = rgba(hot, 0.42 * k);
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    if (k >= 1 && s.famBands.length) drawFracture(ctx, { bands: s.famBands }, t);
  },
  "nervous-haze"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const j = s.fam.hints.jitter;
    if (s.uneasy && k >= 1) return crispUneasy(ctx, s, t);
    const cx = W / 2;
    const cy = H * 0.4;
    ctx.globalCompositeOperation = "screen";
    s.fx.loops.forEach((lp, li) => {
      ctx.strokeStyle = `rgba(255,255,255,${0.2 * k})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const n = 72;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU;
        const r = H * 0.22 * lp.r * (1 + (0.02 + j * 0.05) * sn(t * 0.9 + a * 3, lp.ph + li));
        const x = cx + Math.cos(a) * r * 1.1;
        const y = cy + Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    });
  },
  "gentle-veil"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const breath = 1 + 0.025 * Math.sin(t * 0.5);
    ctx.globalCompositeOperation = "screen";
    ctx.strokeStyle = `rgba(255,255,255,${0.2 * k})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.42, H * 0.3 * breath, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.18 * k})`;
    ctx.fillRect(W / 2 - 60, H * 0.82, 120, 1.5);
  },
  "granular-liquid"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const gr = s.fam.hints.grain;
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = k;
    for (const set of s.strandSets) {
      ctx.save();
      drawStrands(ctx, { ...set, lines: Math.max(5, set.lines - 6), spread: set.spread * 1.6 }, t * 0.35, s.v);
      ctx.restore();
    }
    // slowly crawling speckle — the "viscous grain"
    ctx.globalAlpha = (0.12 + gr * 0.32) * k;
    ctx.globalCompositeOperation = "overlay";
    ctx.save();
    ctx.translate(wrap(t * 4, 0, 192), wrap(t * 2.5, 0, 192));
    ctx.fillStyle = ctx.createPattern(getGrain(), "repeat");
    ctx.fillRect(-192, -192, W + 384, H + 384);
    ctx.restore();
  },
  "radiant-bloom"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const sp = s.fam.hints.spread;
    if (s.reveal && k >= 1) return crispRevelation(ctx, s, t);
    const cx = W / 2;
    const cy = H * 0.45;
    const R = H * (0.35 + sp * 0.35);
    const pal = s.v.palette;
    ctx.globalCompositeOperation = "screen";
    const n = Math.round(80 + sp * 90);
    for (const p of s.fx.particles.slice(0, n)) {
      const prog = wrap(p.off + t * 0.05 * p.sp, 0, 1);
      const r = R * (0.08 + prog);
      const x = cx + Math.cos(p.ang) * r;
      const y = cy + Math.sin(p.ang) * r * 0.95;
      ctx.fillStyle = rgba(mix(lightest(pal), [255, 255, 255], 0.4), (1 - prog) * 0.75 * k);
      ctx.beginPath();
      ctx.arc(x, y, p.size * (1.2 - prog * 0.6), 0, TAU);
      ctx.fill();
    }
  },
  "forward-tension"(ctx, s, t, k) {
    const W = POSTER_W;
    const H = POSTER_H;
    const dir = s.fam.hints.direction;
    const vx = s.fx.vp.x * W;
    const vy = s.fx.vp.y * H;
    ctx.globalCompositeOperation = "screen";
    ctx.setLineDash([60, 40]);
    ctx.lineDashOffset = -t * 90 * (0.4 + dir);
    s.fx.lines.slice(0, 36).forEach((l, i) => {
      const y0 = (i / 36) * H * 1.3 - H * 0.15;
      ctx.strokeStyle = `rgba(255,255,255,${(0.08 + l.w * 0.12) * k})`;
      ctx.lineWidth = 1 + l.w;
      ctx.beginPath();
      ctx.moveTo(-40, y0);
      ctx.lineTo(vx, vy);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
};

// ---------- typography presets ----------
const FLOAT = {
  "airy-display": 10, "light-dissolving": 4, "angular-tension": 2, "controlled-offset": 3,
  "balanced-air": 6, "compressed-readable": 2, "sudden-reveal": 3, "purposeful-slant": 3
};

function paintMain(ctx, text, x, y, light, blur, alpha = 1, art = null) {
  // Art Direction: dark soft halo first, so light text stays readable on bright palettes
  if (art && art.halo > 0) {
    const [r, g, b] = art.haloColor;
    ctx.shadowColor = `rgba(${r},${g},${b},${0.85 * art.halo * alpha})`;
    ctx.shadowBlur = art.haloBlur;
    ctx.fillStyle = `rgba(${r},${g},${b},${0.3 * art.halo * alpha})`;
    ctx.fillText(text, x, y);
    ctx.fillText(text, x, y);
  }
  ctx.shadowColor = "rgba(14,9,34,0.55)";
  ctx.shadowBlur = 50;
  ctx.fillStyle = `rgba(14,9,34,${0.22 * alpha})`;
  ctx.fillText(text, x, y);
  const glow = art ? art.glow : 1;
  ctx.shadowColor = rgba(mix(light, [255, 255, 255], 0.3), 0.55 * alpha * glow);
  ctx.shadowBlur = blur;
  ctx.fillStyle = `rgba(255,255,255,${0.96 * alpha})`;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
  // thin outline in the same colour = thicker strokes for hairline display fonts
  if (art && art.strokePx > 0) {
    ctx.lineJoin = "round";
    ctx.lineWidth = art.strokePx;
    ctx.strokeStyle = `rgba(255,255,255,${0.96 * alpha})`;
    ctx.strokeText(text, x, y);
  }
}

function drawFamilyType(ctx, s, L, t) {
  const { v, fam } = s;
  const P = fam.typo;
  const hn = fam.hints;
  const pal = v.palette;
  const light = lightest(pal);
  const hot = vivid(pal);
  const floatAmp = FLOAT[P] * (1.15 - hn.anchor * 0.7);
  let reveal = 1;
  if (P === "sudden-reveal" && !s.still && !REDUCE_MOTION) {
    const e = clamp((performance.now() - s.createdAt) / 1400, 0, 1);
    reveal = 1 - Math.pow(1 - e, 3);
  }
  const glowBlur = 10 + v.blur * 0.6 + (P === "airy-display" ? 20 + hn.spread * 30 : 0);
  const tune = s.headTune; // Art Direction (contrast / stroke), null for Noto comparison
  const darkest = pal.reduce((a, c) => (luminance(c) < luminance(a) ? c : a), pal[0]);
  const haloColor = mix(darkest, [0, 0, 0], 0.35).map(Math.round);

  const drawLine = (line, x, y, size, w, i, isHead) => {
    ctx.save();
    // ---- transforms per preset ----
    if (P === "angular-tension") {
      ctx.translate(x, y);
      ctx.transform(1, 0, -0.1, 1, 0, 0);
      x = 0; y = 0;
    } else if (P === "purposeful-slant") {
      const drift = (0.5 + 0.5 * Math.sin(t * 0.35)) * hn.direction * 10;
      ctx.translate(x + drift, y);
      ctx.rotate(-0.045);
      x = 0; y = 0;
    } else if (P === "sudden-reveal" && reveal < 1) {
      const cx = x + w / 2;
      const sc = 1.08 - 0.08 * reveal;
      ctx.translate(cx, y);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -y);
    }
    // ---- Art Direction contrast pad: soft dark glow behind the line (bright palettes) ----
    if (tune && tune.halo > 0) {
      const cx = x + w / 2;
      const cy = y - size * 0.38;
      const rx = w / 2 + size * 0.55;
      const ry = size * 0.85;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(rx / ry, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, ry);
      const [r, gg, b] = haloColor;
      g.addColorStop(0, `rgba(${r},${gg},${b},${0.42 * tune.halo})`);
      g.addColorStop(0.55, `rgba(${r},${gg},${b},${0.24 * tune.halo})`);
      g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-ry, -ry, ry * 2, ry * 2);
      ctx.restore();
    }
    // ---- decorative layers (behind main text) ----
    if (P === "angular-tension") {
      const dx = (8 + hn.fracture * 26) * (0.75 + 0.25 * Math.sin(t * 0.9 + i));
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 60, y - size * 1.05, w + 120, size * 0.6);
      ctx.clip();
      ctx.fillStyle = rgba(mix(hot, [255, 255, 255], 0.2), 0.55);
      ctx.fillText(line, x + dx, y);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 60, y - size * 0.45, w + 120, size * 0.75);
      ctx.clip();
      ctx.fillStyle = rgba(pal[1 % pal.length], 0.5);
      ctx.fillText(line, x - dx * 0.7, y);
      ctx.restore();
    } else if (P === "light-dissolving") {
      for (let g = 1; g <= 3; g++) {
        const dy = g * (isHead ? 10 + hn.veil * 14 : 5) + Math.sin(t * 0.4 + g) * 3;
        const a = (0.22 / g) * (0.55 + 0.45 * Math.sin(t * 0.35 + g * 0.9));
        ctx.shadowColor = rgba(light, a);
        ctx.shadowBlur = 8;
        ctx.fillStyle = rgba(light, a);
        ctx.fillText(line, x, y + dy);
      }
      ctx.shadowBlur = 0;
    } else if (P === "controlled-offset") {
      const amp = 2 + hn.jitter * (isHead ? 10 : 5);
      ctx.fillStyle = rgba(mix(pal[1 % pal.length], [255, 255, 255], 0.2), 0.45);
      ctx.fillText(line, x + amp * sn(t * 0.8, i), y + amp * 0.6 * sn(t * 0.7, i + 3));
      ctx.fillStyle = rgba(mix(pal[2 % pal.length], [255, 255, 255], 0.2), 0.38);
      ctx.fillText(line, x - amp * sn(t * 0.75, i + 5), y - amp * 0.5 * sn(t * 0.65, i + 7));
      x += hn.jitter * 1.5 * sn(t * 0.6, i + 9);
    } else if (P === "purposeful-slant") {
      for (let g = 1; g <= 3; g++) {
        ctx.fillStyle = rgba(light, 0.13 / g);
        ctx.fillText(line, x - g * (12 + hn.direction * 22), y);
      }
    } else if (P === "compressed-readable") {
      ctx.strokeStyle = "rgba(14,9,34,0.4)";
      ctx.lineWidth = isHead ? 3 : 2;
      ctx.strokeText(line, x, y);
    } else if (P === "sudden-reveal") {
      ctx.shadowColor = rgba(light, 0.7 * reveal);
      ctx.shadowBlur = 30 + hn.spread * 40;
      ctx.fillStyle = rgba(light, 0.25 * reveal);
      ctx.fillText(line, x, y);
      ctx.shadowBlur = 0;
    }
    // ---- main readable layer ----
    const breath = P === "balanced-air" ? 0.88 + 0.12 * Math.sin(t * 0.5) : 1;
    const art = tune
      ? { halo: tune.halo, glow: tune.glow, haloColor, haloBlur: size * 0.22, strokePx: isHead ? tune.strokeEm * size : 0 }
      : null;
    paintMain(ctx, line, x, y, light, isHead ? glowBlur : glowBlur * 0.5, breath * reveal, art);
    ctx.restore();
  };

  ctx.textBaseline = "alphabetic";
  setType(ctx, L.headWeight, L.headSize, s.fontHead, (L.headEm ?? v.spacingEm) * L.headSize);
  L.headItems.forEach((it, i) => {
    const y = it.top + L.headSize + Math.sin(t * 0.5 + i * 1.3) * floatAmp;
    drawLine(it.line, it.x, y, L.headSize, it.w, i, true);
  });
  setType(ctx, L.restWeight, L.restSize, s.fontRest, v.spacingEm * L.restSize);
  L.restItems.forEach((it, i) => {
    const y = it.top + L.restSize * 1.02 + Math.sin(t * 0.45 + i) * floatAmp * 0.6;
    drawLine(it.line, it.x, y, L.restSize, it.w, i + 10, false);
  });
}

// ---------- family frame ----------
function drawFamilyPoster(ctx, s, t, L) {
  const W = POSTER_W;
  const H = POSTER_H;
  const { v, fam } = s;
  const pal = v.palette;
  const o = s.off.getContext("2d");
  // background-only time (bgRatio = 1 unless an experiment boosts Burn Fracture)
  const tb = t * (s.bgRatio || 1);
  s.rs = s.rup ? ruptureState(tb, s) : null;

  // 1. soft layer: base + primary + secondary
  o.globalCompositeOperation = "source-over";
  o.globalAlpha = 1;
  o.filter = "none";
  const dk = darkest(pal);
  const bg = o.createLinearGradient(0, 0, BLUR_W * 0.3, BLUR_H);
  const baseDark = fam.id === "gentle-veil" || fam.id === "solar-silk" ? 0.5 : fam.id === "radiant-bloom" ? 0.6 : 0.72;
  bg.addColorStop(0, rgba(mix(dk, [10, 8, 24], baseDark)));
  bg.addColorStop(1, rgba(mix(pal[pal.length - 1], [10, 8, 24], baseDark + 0.12)));
  o.fillStyle = bg;
  o.fillRect(0, 0, BLUR_W, BLUR_H);
  if (filterSupported) o.filter = `blur(${(1.5 + fam.hints.veil * 6 + v.blur * 0.1).toFixed(1)}px)`;
  o.globalCompositeOperation = "screen";
  SOFT[fam.id](o, s, tb, 1, BLUR_W, BLUR_H);
  if (fam.secondaryK > 0) {
    o.globalCompositeOperation = fam.secondary === "nervous-haze" ? "source-over" : "screen";
    SOFT[fam.secondary](o, s, tb, fam.secondaryK, BLUR_W, BLUR_H);
  }
  o.filter = "none";
  o.globalCompositeOperation = "source-over";

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(s.off, 0, 0, W, H);

  // 2. crisp layer
  ctx.save();
  CRISP[fam.id](ctx, s, tb, 1);
  ctx.restore();
  if (fam.secondaryK > 0) {
    ctx.save();
    CRISP[fam.secondary](ctx, s, tb, fam.secondaryK);
    ctx.restore();
  }

  // 3. vignette + grain (grain hint)
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  const vg = ctx.createRadialGradient(W * 0.5, H * 0.45, H * 0.25, W * 0.5, H * 0.5, H * 0.8);
  vg.addColorStop(0, "rgba(8,6,20,0)");
  vg.addColorStop(1, `rgba(8,6,20,${fam.id === "nervous-haze" ? 0.55 : 0.4})`);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = 0.05 + fam.hints.grain * 0.15;
  ctx.fillStyle = ctx.createPattern(getGrain(), "repeat");
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  // 4. Thai typography (main text always readable)
  drawFamilyType(ctx, s, L, t);

  // 5. editorial marks
  drawEditorial(ctx, s, L);
  ctx.restore();
}
