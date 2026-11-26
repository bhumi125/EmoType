// The ONLY network call the frontend makes. It goes to OUR Express backend,
// which holds the AI4Thai key and applies emotionMapping.mjs.
// No AI4Thai URL or API key ever appears in this React app.

const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");
export const GENERATE_URL = `${API_BASE}/api/generate`;

export async function generateEmotype(text, { timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetch(GENERATE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }), // text only — art style is never sent
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      throw new Error("Backend ตอบช้าเกินไป (เกิน 20 วินาที) ลองใหม่อีกครั้ง");
    }
    throw new Error("เชื่อมต่อ backend ไม่ได้ — ตรวจว่า Node server รันอยู่ที่พอร์ต 3000");
  }
  clearTimeout(timer);

  const payload = await response.json().catch(() => ({}));
  // Vite's proxy answers 502/504 with an empty body when nothing listens on :3000
  if (!response.ok && !payload.error && [502, 503, 504].includes(response.status)) {
    throw new Error("ยังไม่ได้เชื่อม backend — เปิด Node server ที่พอร์ต 3000 ก่อน แล้วกด Generate ใหม่");
  }
  if (!response.ok || payload.success !== true) {
    throw new Error(payload.error || `Backend ส่งผลไม่สำเร็จ (HTTP ${response.status})`);
  }
  if (!payload.visual || !payload.analysis) {
    throw new Error("รูปแบบข้อมูลจาก backend ไม่ครบ (ไม่มี analysis หรือ visual)");
  }
  return payload;
}
