// Reads the backend response (Quality v4 + Pathumma Bridge v5 + Visual Mapping v3)
// for the Reflection page. Field locations follow EMOTYPE_BackendV4_Frontend_Handoff.md:
//   data.mode                        'hybrid' | 'ssense-only'
//   data.analysis.interpretation     → What We Notice
//   data.analysis.reflectionMessage  → A Gentle Reflection
//   data.analysis.artworkTitle       → artwork title
//   data.visual.visualFamily (+ visualFamilyName, presets, renderHints) → Translating into Art
//   data.analysis.fieldSources etc.  → Debug only, never on the main page
// Never read data.visualFamily / data.reflectionMessage / data.analysis.palette,
// and never use data.visual.style to choose the look.

import { FAMILY_INFO } from "./posterRenderer.js";

const str = (v) => (typeof v === "string" ? v.trim() : "");

export function readReflection(result) {
  const a = result?.analysis || {};
  const vis = result?.visual || {};
  const rawMode = str(result?.mode).toLowerCase();
  const interpretation = str(a.interpretation);
  // older backend (no `mode`): treat as hybrid only if Pathumma text exists
  const mode = rawMode || (interpretation ? "hybrid" : "ssense-only");
  const hybrid = mode === "hybrid";
  const family = FAMILY_INFO[str(vis.visualFamily)] ? str(vis.visualFamily) : "";

  return {
    mode,
    hybrid,
    interpretation: hybrid ? interpretation : "",
    // shown only for hybrid responses that actually carry it (may come from
    // Pathumma or the Quality Guard's local-fallback — both are valid)
    reflectionMessage: hybrid ? str(a.reflectionMessage) : "",
    artworkTitle: str(a.artworkTitle),
    family,
    familyName: family ? str(vis.visualFamilyName) || FAMILY_INFO[family].name : "",
    familyTh: family ? FAMILY_INFO[family].th : "",
    shaderPreset: str(vis.shaderPreset),
    motionPreset: str(vis.motionPreset),
    typographyPreset: str(vis.typographyPreset),
    renderHints: vis.renderHints && typeof vis.renderHints === "object" ? vis.renderHints : null,
    positiveWords: (a.positiveWords || []).filter(Boolean),
    negativeWords: (a.negativeWords || []).filter(Boolean)
  };
}

/** Everything the dev-only Debug panel shows. */
export function readDebug(result) {
  const a = result?.analysis || {};
  const vis = result?.visual || {};
  return {
    mode: result?.mode ?? "(none)",
    primaryEmotion: a.primaryEmotion ?? "(none)",
    secondaryEmotion: a.secondaryEmotion ?? "(none)",
    relationship: a.relationship ?? "(none)",
    reflectionSource: a.reflectionSource ?? "(none)",
    visualFamily: vis.visualFamily ?? "(none → legacy aurora)",
    familySource: vis.familySource ?? "(none)",
    secondaryFamily: vis.secondaryFamily ?? "(none)",
    blendMode: vis.blendMode ?? "(none)",
    shaderPreset: vis.shaderPreset ?? "(none)",
    motionPreset: vis.motionPreset ?? "(none)",
    typographyPreset: vis.typographyPreset ?? "(none)",
    compositionPreset: vis.compositionPreset ?? "(none)",
    modifiers: vis.modifiers ?? [],
    renderHints: vis.renderHints ?? {},
    fieldSources: a.fieldSources ?? {},
    emotionProfile: result?.emotionProfile ?? null,
    visualMetaphor: a.visualMetaphor ?? "(none)",
    legacyStyle: vis.style ?? "(none)"
  };
}

export const NEUTRAL_NOTICE =
  "ข้อความนี้วิเคราะห์ด้วย S-Sense อย่างเดียว จึงยังไม่มีการตีความเพิ่มเติม — งานศิลปะสร้างจากคำและทิศทางของข้อความที่ตรวจพบ";

export const HINT_LABELS = {
  grain: "grain · เนื้อหยาบ",
  fracture: "fracture · การแตกคม",
  jitter: "jitter · การไหว",
  veil: "veil · ความโปร่งนุ่ม",
  spread: "spread · การแผ่ออก",
  anchor: "anchor · ความมั่นคงของตัวอักษร",
  direction: "direction · ทิศทาง"
};

/** Plain-language description of the legacy visual values (deterministic, no AI). */
export function describeVisual(v) {
  const speed = v.flowSpeed < 0.25 ? "เคลื่อนไหวช้ามาก" : v.flowSpeed < 0.6 ? "เคลื่อนไหวช้า ๆ ต่อเนื่อง" : v.flowSpeed < 1 ? "เคลื่อนไหวค่อนข้างเร็ว" : "เคลื่อนไหวเร็ว มีพลัง";
  const soft = v.blur >= 22 ? "แสงฟุ้งนุ่ม" : v.blur >= 12 ? "แสงอ่อน" : "แสงคมชัด";
  const weight = v.fontWeight < 300 ? "ตัวอักษรบางมาก" : v.fontWeight < 450 ? "ตัวอักษรบาง" : v.fontWeight < 600 ? "ตัวอักษรน้ำหนักกลาง" : "ตัวอักษรหนา";
  return [soft, speed, weight].join(" · ");
}
