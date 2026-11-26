// DEV-ONLY stand-in for the real backend (Quality v4 + Pathumma Bridge v5 +
// Visual Mapping v3 JSON shape). Returns FAKE data — never use it for the
// demo or presentation.
// Run:  npm run mock   (listens on http://localhost:3000)
// Add to the message to simulate cases:
//   #fail          → backend error
//   #ssense        → mode "ssense-only" (no Pathumma fields, no visualFamily)
//   #noreflect     → hybrid but without reflectionMessage
//   #v2            → old v2 visual (no visualFamily) → frontend falls back to aurora
//   #fam=<family>  → force a family, e.g. #fam=burn-fracture
import http from "node:http";

const FAMILIES = {
  "solar-silk": { title: "แสงอุ่นของวันนี้", emo: "joy", pal: ["#8A4B2E", "#F2B36B", "#FFE2A8"], shader: "warm-translucent-silk", motion: "expanding-wave", typo: "airy-display", hints: { grain: 0.15, fracture: 0, jitter: 0, veil: 0.4, spread: 0.8, anchor: 0.45, direction: 0.35 } },
  "mist-dissolve": { title: "หมอกบาง ๆ ในใจ", emo: "sadness", pal: ["#3A4660", "#8A9BB8", "#C9D2E3"], shader: "diffused-fog", motion: "slow-dissolve", typo: "light-dissolving", hints: { grain: 0.2, fracture: 0, jitter: 0.05, veil: 0.8, spread: 0.3, anchor: 0.3, direction: 0.2 } },
  "burn-fracture": { title: "ไฟในใจ", emo: "anger", pal: ["#3A0F1A", "#C0392B", "#FF8A4C"], shader: "hot-fractured-fluid", motion: "directional-rupture", typo: "angular-tension", hints: { grain: 0.35, fracture: 0.7, jitter: 0.3, veil: 0.2, spread: 0.3, anchor: 0.55, direction: 0.7 } },
  "nervous-haze": { title: "เสียงสั่นเบา ๆ", emo: "anxiety", pal: ["#2B2540", "#6B5E8C", "#A99CC9"], shader: "unsettled-vignette", motion: "uneasy-drift", typo: "controlled-offset", hints: { grain: 0.3, fracture: 0.15, jitter: 0.55, veil: 0.5, spread: 0.3, anchor: 0.35, direction: 0.3 } },
  "gentle-veil": { title: "ช่วงเวลาพัก", emo: "relief", pal: ["#A9BFCD", "#E0DDE8", "#B5D8D9"], shader: "translucent-soft-veils", motion: "slow-breathing", typo: "balanced-air", hints: { grain: 0.1, fracture: 0, jitter: 0, veil: 0.7, spread: 0.6, anchor: 0.5, direction: 0.15 } },
  "granular-liquid": { title: "เนื้อหนืดของความรู้สึก", emo: "disgust", pal: ["#3B3A2A", "#7D7A52", "#B8B48A"], shader: "grainy-viscous-folds", motion: "resistant-flow", typo: "compressed-readable", hints: { grain: 0.75, fracture: 0.1, jitter: 0.1, veil: 0.3, spread: 0.3, anchor: 0.6, direction: 0.3 } },
  "radiant-bloom": { title: "แสงที่แผ่ออก", emo: "surprise", pal: ["#4A2A7A", "#F2C6FF", "#FFF2B8"], shader: "radial-bloom-particles", motion: "expand-decay", typo: "sudden-reveal", hints: { grain: 0.15, fracture: 0.05, jitter: 0.05, veil: 0.4, spread: 0.85, anchor: 0.45, direction: 0.2 } },
  "forward-tension": { title: "ก้าวต่อไป", emo: "hope", pal: ["#1E3050", "#4F8FC0", "#A8E0F0"], shader: "directional-strands", motion: "forward-drift", typo: "purposeful-slant", hints: { grain: 0.2, fracture: 0.15, jitter: 0.05, veil: 0.3, spread: 0.45, anchor: 0.65, direction: 0.85 } }
};

function pickFamily(text) {
  const forced = text.match(/#fam=([a-z-]+)/);
  if (forced && FAMILIES[forced[1]]) return forced[1];
  if (/โกรธ|โมโห|หงุดหงิด/.test(text)) return "burn-fracture";
  if (/กังวล|กลัว|เครียด/.test(text)) return "nervous-haze";
  if (/เศร้า|ผิดหวัง|เสียใจ|เหนื่อย/.test(text)) return "mist-dissolve";
  if (/พัก|โล่ง|สบาย/.test(text)) return "gentle-veil";
  if (/ขยะแขยง|รังเกียจ/.test(text)) return "granular-liquid";
  if (/ตกใจ|ว้าว|ไม่น่าเชื่อ/.test(text)) return "radiant-bloom";
  if (/หวัง|สู้|ตั้งใจ/.test(text)) return "forward-tension";
  return "solar-silk";
}

http
  .createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return res.end();
    if (req.method === "GET" && req.url === "/api/health") {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ ok: true, version: "mock-v4" }));
    }
    if (req.method !== "POST" || req.url !== "/api/generate") {
      res.statusCode = 404;
      return res.end(JSON.stringify({ success: false, error: "not found" }));
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      let text = "";
      try { text = String(JSON.parse(body).text || "").trim(); } catch {}
      if (!text) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ success: false, error: "text is required" }));
      }
      if (text.includes("#fail")) {
        res.statusCode = 502;
        return res.end(JSON.stringify({ success: false, error: "AI4Thai S-Sense ไม่ตอบกลับ (mock error)" }));
      }
      const clean = text.replace(/#[\w=-]+/g, "").trim();
      const famId = pickFamily(text);
      const F = FAMILIES[famId];
      const ssenseOnly = text.includes("#ssense");
      const neg = /เหนื่อย|เศร้า|เสียใจ|ผิดหวัง|โกรธ|กังวล|กลัว/.test(clean);
      const pos = /สุข|ชอบ|ดีใจ|สำเร็จ|รัก|หวัง/.test(clean);
      const analysis = {
        text: clean,
        polarity: neg && !pos ? "negative" : "positive",
        mood: neg && pos ? "mixed" : neg ? "negative" : pos ? "positive" : "neutral",
        positiveWords: pos ? ["ดีใจ"] : [],
        negativeWords: neg ? ["เหนื่อย"] : [],
        score: "66.67"
      };
      const visual = { palette: F.pal, blur: 20, fontWeight: 350, flowSpeed: 0.35, letterSpacing: "0.06em", layerCount: 3, distortion: 0.12, style: "aurora-typography" };
      if (!ssenseOnly) {
        Object.assign(analysis, {
          primaryEmotion: text.includes("#fear") && F.typo === "controlled-offset" ? "fear" : F.emo, // "#fear" tests the Fear font pair
          secondaryEmotion: neg && pos ? "pride" : "none",
          relationship: neg && pos ? "mixed" : "single",
          interpretation: "ข้อความนี้อาจกำลังบอกถึงความรู้สึกที่มีหลายชั้นในวันเดียวกัน (mock)",
          visualMetaphor: "Soft translucent layers opening into quiet space",
          artworkTitle: F.title,
          reflectionSource: "pathumma",
          fieldSources: { primaryEmotion: "pathumma", interpretation: "pathumma", reflectionMessage: text.includes("#noreflect") ? "missing" : "pathumma", artworkTitle: "local-fallback" }
        });
        if (!text.includes("#noreflect")) {
          analysis.reflectionMessage = "ความเหนื่อยกับความภูมิใจอยู่ด้วยกันได้ในวันเดียว (mock)";
        }
        if (!text.includes("#v2")) {
          Object.assign(visual, {
            visualFamily: famId,
            visualFamilyName: famId.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "),
            familySource: "primary",
            secondaryFamily: neg && pos && famId !== "solar-silk" ? "solar-silk" : "",
            blendMode: neg && pos ? "soft-crossfade" : "single-family",
            shaderPreset: F.shader,
            motionPreset: F.motion,
            typographyPreset: F.typo,
            compositionPreset: "centered-field",
            renderHints: F.hints,
            modifiers: neg && pos ? ["secondary-pride"] : [],
            accessibility: { reducedMotionSupported: true, flashFree: true, thaiTextMustRemainReadable: true }
          });
        }
      }
      setTimeout(() => {
        res.end(JSON.stringify({ success: true, mode: ssenseOnly ? "ssense-only" : "hybrid", analysis, visual, emotionProfile: { valence: neg && !pos ? -0.5 : 0.4 } }));
      }, 600);
    });
  })
  .listen(3000, () => console.log("MOCK backend v4 (fake data) on http://localhost:3000"));
