# EMOTYPE — React Frontend

หน้าเว็บ React + Vite สำหรับ EMOTYPE: พิมพ์ความรู้สึก → backend (Node/Express) เรียก AI4Thai S-Sense + emotionMapping → หน้าเว็บวาดโปสเตอร์ Aurora Typography ที่เคลื่อนไหว, Pause ได้ และ Save PNG ได้

## Backend v4 → UI mapping (ตาม EMOTYPE_BackendV4_Frontend_Handoff.md)

| ส่วนบนหน้าเว็บ | ค่าที่อ่าน |
|---|---|
| กล่อง YOUR WORDS / ARTWORK TITLE | ข้อความของผู้ใช้ / `data.analysis.artworkTitle` แยกเป็น 2 กล่องที่มีป้ายชัด ทั้งบนหน้าเว็บและบนโปสเตอร์ |
| ป้ายโหมด | `data.mode` (`hybrid` / `ssense-only`) |
| 01 What We Notice | `data.analysis.interpretation` (hybrid) / ข้อความกลาง ๆ (ssense-only) + คำที่ S-Sense พบ |
| 02 A Gentle Reflection | `data.analysis.reflectionMessage` (hybrid และมีค่า) |
| 03 Translating into Art | `data.visual.palette` + `visualFamilyName` + คำอธิบายตระกูลภาพ; กด "ดูค่าตัวแปรภาพทั้งหมด" จะเห็น `visualFamily`, `shaderPreset`, `motionPreset`, `typographyPreset`, `renderHints` |
| 04 Your EMOTYPE (ภาพ) | `data.analysis.text` + `data.visual.visualFamily`, `typographyPreset`, `renderHints`, `secondaryFamily`, `blendMode`, `palette` และค่า v1/v2 (`blur`, `flowSpeed`, `fontWeight`, `letterSpacing`, `distortion`) |
| Debug (dev เท่านั้น) | `data.mode`, `primaryEmotion`, `secondaryEmotion`, `relationship`, `reflectionSource`, `fieldSources`, `familySource`, `modifiers`, `emotionProfile`, `visualMetaphor` |

- **ไม่ใช้** `data.visual.style` เลือกภาพ (ยังเป็น `aurora-typography` เพื่อรองรับระบบเก่า)
- `fieldSources`, `score`, `emotionProfile` ไม่แสดงบนหน้าหลัก ดูได้ในแผง DEBUG
- Logic อ่านค่าอยู่ใน `src/lib/reflection.js`

## Visual Family renderer (Visual Renderer Contract v3)

อยู่ใน `src/lib/posterRenderer.js` (ส่วนท้ายไฟล์) วาดทุกอย่างลง canvas เดียว Save PNG และ Share to Story จึงยังได้ภาพตรงกับที่เห็น

| `visualFamily` | รูปทรง / พื้นผิว | การเคลื่อนไหว | `typographyPreset` เริ่มต้น |
|---|---|---|---|
| `solar-silk` | ริ้วผ้าไหมโปร่ง + แสงอุ่นจากล่าง | ลอยขึ้น แผ่ขยาย | `airy-display` เบา โปร่ง มีแสงโอบ |
| `mist-dissolve` | หมอกหลายก้อน + เส้นรบกวนจาง ๆ | ล่องช้า ค่อย ๆ จาง | `light-dissolving` บาง มีเงาซ้อนจางด้านล่าง |
| `burn-fracture` | เส้นร้อนพุ่งไปทางเดียว + เศษแหลมจากจุดแตก + แถบเหลื่อม | แรงปะทะเป็นจังหวะ (ไม่กะพริบ) | `angular-tension` หนา เอียง มีชั้นสีถูกเฉือนเลื่อน |
| `nervous-haze` | เงาครอบขอบที่ไม่เรียบ + เส้นวงสั่นเบา ๆ | ไหวไม่สม่ำเสมอ | `controlled-offset` มีเงาสีเยื้องขยับเล็กน้อย |
| `gentle-veil` | ม่านแสงแนวตั้ง + พื้นที่ว่าง + วงบาง | หายใจช้า ๆ | `balanced-air` จัดกลาง ช่องไฟโปร่ง |
| `granular-liquid` | ชั้นหนา ๆ หนืด + เม็ดหยาบคืบช้า | ไหลต้านทาน | `compressed-readable` แน่น หนาขึ้น มีขอบเข้ม |
| `radiant-bloom` | แสงกลาง + วงแผ่ออก + อนุภาคพุ่งออก | ขยายแล้วจาง | `sudden-reveal` จัดกลาง ปรากฏตัวพร้อมแสงรอบ |
| `forward-tension` | ริ้วแสงพุ่งเข้าจุดหาย + เส้นประวิ่งไปข้างหน้า | เคลื่อนไปทางเดียว | `purposeful-slant` เอียงขึ้นนิด มีเงาตามหลัง |

- `renderHints` (0–1): `grain` ความหยาบ, `fracture` จำนวน/ความแรงของเศษแตก, `jitter` ระยะไหว (เป็น 0 เมื่อเปิด reduced motion), `veil` ความฟุ้ง, `spread` การแผ่, `anchor` น้ำหนักและความนิ่งของตัวอักษร, `direction` ความแรงของทิศทาง ถ้า backend ไม่ส่งค่าไหนมา จะใช้ค่าเริ่มต้นของตระกูลนั้น
- `secondaryFamily` + `blendMode` → วาดลักษณะเด่นของตระกูลรองทับบาง ๆ (`soft-crossfade` 25%, `coherent-blend` 35%, `dual-layer-contrast` 45%, `single-family` ไม่วาด)
- ถ้าไม่มี `visualFamily` (v1/v2 หรือ ssense-only) หรือเป็นชื่อที่ไม่รู้จัก → ใช้ Aurora เดิม ไม่ crash
- ตัวอักษรหลักวาดทั้งบรรทัดทุกครั้ง (ไม่แยกสระ/วรรณยุกต์) และมีเงาเข้มรองให้อ่านออก
- ฟอนต์ยังเป็น Noto Sans/Serif Thai (OFL) รอทีมคัดฟอนต์ตาม Typography Mapping Spec ก่อนเปลี่ยน
- **หน้าทดสอบ:** `npm run dev` แล้วเปิด `http://localhost:5173/dev/families.html` จะเห็นข้อความเดียวกันใน 8 ตระกูล + Aurora เดิมเรียงกัน (ใช้เทียบตาม Contract ข้อ 3)

## Font Registry (ฟอนต์ของตัวงาน)

- ไฟล์ตั้งค่า: `src/lib/fontRegistry.js` แยกจาก renderer จะเปลี่ยนฟอนต์ได้โดยไม่ต้องแก้โค้ดส่วนวาด
- อ่าน `data.visual.typographyPreset` แล้วเลือก `main` (หัวเรื่องใหญ่) กับ `accent` (บรรทัดรอง) ฟอนต์ตัวเดียวกันใช้เป็น accent ให้อีกอารมณ์ได้ เช่น Samphan Condensed เป็น main ของ `purposeful-slant` (Hope) และเป็น accent ของ `angular-tension` (Anger)
- **ชื่อหลัก (canonical) = ชื่อที่ Backend Mapping v3 ส่งจริง (เช็กกับ `visualFamilyMapping.mjs` แล้ว):** `airy-display`, `light-dissolving`, `angular-tension`, `controlled-offset`, `balanced-air`, `compressed-readable`, `sudden-reveal`, `purposeful-slant`
- ชื่ออื่นรับเป็น alias (`PRESET_ALIASES`) — ใช้ได้เหมือนกัน: `nervous-offset` / `unstable-offset` → `controlled-offset`, `granular-pressure` / `viscous-texture` → `compressed-readable`, `radiant-reveal` / `expansive-reveal` → `sudden-reveal`, `forward-anchored` / `forward-lean` → `purposeful-slant`
- ฟอนต์โหลดเสร็จช้ากว่า timeout (8 วิ) → โปสเตอร์วาด Noto ไปก่อน แล้ววาดใหม่ด้วยฟอนต์จริงอัตโนมัติเมื่อโหลดเสร็จ
- ทดลองรอบแรก: Anger (`angular-tension`) ใช้ SP KinKuSi เป็น main และ Samphan Condensed เป็น accent
- **หน้าเทียบฟอนต์:** `npm run dev` แล้วเปิด `http://localhost:5173/dev/font-compare.html` จะเห็นโปสเตอร์แบบ Noto เดิมกับฟอนต์ใน Registry วางคู่กัน 5 ประโยค (มีสระบน/ล่างและวรรณยุกต์ซ้อน) และแถบตัวอักษรสำหรับดูว่าสระกับวรรณยุกต์ชนกันไหม
- **Font Mapping v1 (ล็อก 17 พ.ย. 2026)** อยู่ใน `FONT_REGISTRY` · ค่า Art Direction รายพรีเซ็ตอยู่ใน `ART_DIRECTION` (heroScale, trackingEm, lineHeight, strokeEm, halo, glow) — Renderer เป็นคนคำนวณขนาดจริงเสมอ
- **กฎขนาด (Renderer):** Hero Priority = ลองหัวเรื่องใหญ่สุดตาม `heroScale` แล้วลดทีละ 0.05 จนกว่าจะพอดี *โดยไม่บีบ accent* · Adaptive Composition = ถ้าไม่พอ ให้ลองตัดบรรทัดรองให้กว้างขึ้น (64% → 72% → 80%) ก่อน แล้วค่อยลดขนาดทั้งชุด · ข้อความต้นฉบับครบอยู่ในการ์ด YOUR WORDS บนหน้าเว็บเสมอ
- **Font A/B Fine-tune:** `/dev/font-ab.html?preset=...` — A = ค่าที่ใช้จริง, B = ฟอร์มทดลอง (เปลี่ยนฟอนต์/ค่า Art Direction ได้, ค่าอยู่ใน URL ส่งให้ทีมดูได้) ส่งผ่าน `fontOverride` เฉพาะหน้านี้ ไม่แก้ไฟล์ Registry
- **Forward Tension hero:** ตารางเป้าหมายจาก Art Direction (`heroScaleByLongestLine`: ≤8 ตัว ×1.3 · ≤15 ×1.2 · ≤22 ×1.1 · ยาวกว่านั้น ×1.0) เป็นเพดาน → Renderer ใส่ค่าก่อนจัด Layout แล้ว fit ใหม่ ลดลงทีละ 0.05 ได้ถึง 1.0 ถ้าพื้นที่ไม่พอ · `getTypographyArtDirection(preset, headLines)` ให้ค่าเดียวกันตาม API ใน HANDOFF
- **ทดสอบ Mapping:** `node dev/test-font-mapping.mjs` (8 คู่ที่อนุมัติ, alias, ตาราง hero, API เดิมครบ)
- **Background Motion (Burn Fracture, ทดลอง):** ตัวคูณมีผลเฉพาะพื้นหลัง `effectiveBackgroundFlow = clamp(visual.flowSpeed × boost, 0.1, 0.95)` เฉพาะ `visualFamily === "burn-fracture"` (+ `motionPreset` = `directional-rupture` หรือว่าง) — หัวเรื่อง/accent ใช้เวลาเดิม ไม่สั่น · pattern `streaks` = เส้นแสงเดิม, `rupture` = pressure → rupture → recoil/settle (รอยแตกไม่สมมาตร 3 จุดสลับกัน, เศษแตก, shear bands เฉพาะจังหวะปะทะ) · **production = B: rupture ×1.6** (ทีมเลือก 18 พ.ย. 2026, `BG_MOTION_DEFAULT` ใน posterRenderer.js) ใช้กับ Burn Fracture เท่านั้น Family อื่นใช้ motion เดิม · กลับไปดูแบบเดิมได้ด้วย `?bgBoost=1&bgPattern=streaks`
  - ลองในแอปจริง: `?bgBoost=1.6&bgPattern=rupture` (ดูค่าที่ใช้ใน DEBUG: `visual.flowSpeed`, `effectiveBackgroundFlow`)
  - เทียบ 6 แบบพร้อมกัน: `/dev/motion-ab.html` (`?tiles=B-streaks,B-rupture` เลือกช่อง)
- **ดู Background Motion ทุก Family:** `/dev/family-motion.html` (`?flow=0.4`, `?fams=nervous-haze,radiant-bloom`) — Renderer ปัจจุบัน ฟอนต์ตาม Mapping v1 ใช้ประเมินก่อนทำ A/B ราย Family
- **A/B Background (ทดลอง ยังไม่ใช่ production):** `BG_PATTERNS` ใน posterRenderer.js — Nervous Haze: `current` / `uneasy` (ขอบวง-เส้นถูกรบกวนเป็นช่วงไม่เท่ากัน บุ๋ม/ปูดเร็วแล้วคืนตัวช้า ศูนย์กลางขยับแล้วค้าง grain กระเพื่อมเฉพาะจุด) · Radiant Bloom: `current` / `revelation` (สะสมแสงสั้น → ปล่อยแสงและอนุภาคเร็ว → จาง → พัก, จุดกำเนิดสลับ 3 ตำแหน่ง) · ไม่เพิ่มตัวคูณความเร็ว
  - ในแอป: `?bgPattern=uneasy` หรือ `?bgPattern=revelation` (มีผลเฉพาะ Family นั้น) · DEBUG แสดงแถว `background pattern`
  - เทียบ A/B: `/dev/family-motion.html?fams=nervous-haze,nervous-haze&patterns=current,uneasy&labels=A,B`
- **ใช้ฟอนต์เหล่านี้เฉพาะในตัวงาน (canvas)** ส่วนหน้าเว็บ ข้อความ Reflection และป้ายต่าง ๆ ยังเป็น Noto Sans Thai
- วางไฟล์ฟอนต์ที่ตรวจลิขสิทธิ์แล้วไว้ใน `public/fonts/` ตามชื่อที่บอกใน `public/fonts/README.txt` หรือใส่ `url` ของ font host ที่รองรับ CORS
- ถ้าไม่มีไฟล์ หรือโหลดไม่สำเร็จ จะใช้ Noto Sans Thai แทนอัตโนมัติ และพอฟอนต์โหลดเสร็จทีหลัง ภาพจะวาดใหม่ให้เอง
- แผง DEBUG มีแถว `font · main` / `font · accent` บอกสถานะ (`loaded` / `failed → Noto Sans Thai`)

## แผง DEBUG
- โผล่เองเมื่อรัน `npm run dev` (ปุ่ม DEBUG มุมซ้ายล่าง) ใน build จริงจะซ่อน ยกเว้นใส่ `?debug` ต่อท้าย URL
- มีสวิตช์ "เทียบกับ renderer เดิม" ให้สลับระหว่างภาพ v3 กับ Aurora เดิมจากผลเดียวกัน

## ต่อกับ backend ผ่าน VS Code Forwarded URL
ใน `.env` ใส่ `VITE_PROXY_TARGET=https://<FORWARDED-URL>` (ไม่ต้องลงท้าย `/api`) แล้วรัน `npm run dev` ใหม่ หน้าเว็บยังเรียก `/api/generate` เหมือนเดิม

## Flow ของหน้าเว็บ

1. **Splash** แสดง 2 วินาที (คลิกเพื่อข้ามได้ / ใส่ `?nosplash` ต่อท้าย URL เพื่อปิดตอน dev)
2. **หน้าพิมพ์ (Tell me how you feel):** มีแค่ brand, ช่องพิมพ์ข้อความ, art style และปุ่ม Generate ไม่มีโปสเตอร์ในหน้านี้
3. **หน้าผลลัพธ์:** หน้าเดียวไล่ลงมาเป็น AI Reflection → YOUR EMOTYPE → Gallery
   - หัวเรื่อง: ถ้าเป็น `hybrid` และมี `analysis.artworkTitle` จะใช้ชื่อนี้ ถ้าไม่มีจะขึ้น "นี่คือสิ่งที่เราเห็นในข้อความของคุณ" ใต้หัวเรื่องเป็นข้อความของผู้ใช้ และมีป้ายบอกโหมด S-SENSE + PATHUMMA หรือ S-SENSE ONLY
   - **WHAT WE NOTICE:** ถ้า `mode === "hybrid"` จะแสดง `analysis.interpretation` ถ้าเป็น `ssense-only` จะแสดงข้อความกลาง ๆ ว่ายังไม่มีการตีความเพิ่มเติม (ไม่สรุปว่าไม่มีความรู้สึก) ทั้งสองโหมดแสดงคำที่ S-Sense พบไว้ด้วย
   - **A GENTLE REFLECTION:** แสดง `analysis.reflectionMessage` และจะโผล่เฉพาะเมื่อ backend ส่งมาเท่านั้น ไม่เอา `interpretation` มาใช้แทน
   - **TRANSLATING INTO ART:** วงสีจาก `visual.palette` + `analysis.visualMetaphor` (ถ้าไม่มีจะใช้ "Aurora Typography") + คำอธิบายภาพที่สร้างจากค่า visual แบบตายตัว และกดดูค่าตัวแปรทั้งหมดได้
   - **YOUR EMOTYPE:** โปสเตอร์ (ถ้ามี `artworkTitle` จะพิมพ์ชื่อลงบนภาพด้วย) + Pause / Save PNG / Regenerate + Share to Story + alternate versions
   - **Gallery** ต่อจากรูป
   - `primaryEmotion` / `secondaryEmotion` / `relationship` ยังไม่แสดงใน UI (ดูได้ใน `?debug=1`) เก็บไว้ใช้ตอนทำ Visual Family
   - เลขลำดับขั้นจะปรับเองตามข้อมูลที่ได้ (มี / ไม่มี reflectionMessage)
   - Logic ทั้งหมดอยู่ใน `src/lib/reflection.js`
4. เลื่อนลงแล้วส่วน Gallery จะค่อย ๆ โผล่ขึ้นมา (`src/components/Reveal.jsx`) และรองรับ `prefers-reduced-motion`

> ถ้าทีมไม่อยากให้แสดง `mood` เป็นประโยค ให้ลบ moodLine ใน `reflection.js` ออก

## วิธีรัน

```bash
npm install
npm run dev          # เปิด http://localhost:5173
```

ต้องรัน **backend ของทีมที่พอร์ต 3000** ไปพร้อมกัน ตัว Vite จะส่ง `/api/*` ต่อไปให้ `http://localhost:3000` เอง ไม่ต้องตั้ง CORS เพิ่ม

- ถ้า backend อยู่ **คนละเครื่อง** ให้ก๊อป `.env.example` เป็น `.env` แล้วตั้งค่า `VITE_PROXY_TARGET=http://<IP เครื่อง backend>:3000` (ห้ามใช้ `localhost` เพราะจะหมายถึงเครื่องตัวเอง)
- Build สำหรับนำเสนอ: `npm run build` แล้วตามด้วย `npm run preview` (http://localhost:4173 ใช้ proxy แบบเดียวกัน)
- ใส่ `?debug=1` ต่อท้าย URL ถ้าอยากดู JSON ดิบที่ backend ส่งมา (ผู้ใช้ทั่วไปมองไม่เห็นส่วนนี้)

### ทดสอบกับ backend พอร์ต 3001 (ตัวที่กำลังเพิ่ม reflectionMessage)
ใส่ `VITE_PROXY_TARGET=http://localhost:3001` ใน `.env` แล้วรัน `npm run dev` ใหม่ ถ้าจะกลับไปใช้ตัว 3000 ก็เปลี่ยนเลขกลับ

### Mock backend (สำหรับ dev เท่านั้น)
`npm run mock` จะเปิดเซิร์ฟเวอร์ปลอมที่พอร์ต 3000 ตอบ JSON หน้าตาเหมือนของจริง **แต่ข้อมูลเป็นของปลอม** มีไว้ใช้ทำ UI ระหว่างที่ยังไม่มีคีย์เท่านั้น ห้ามใช้ตอนเดโมหรือนำเสนอ ตอบ JSON ตามแบบ v4 (มี `visualFamily`, presets, `renderHints`, `fieldSources`) โดยเลือกตระกูลจากคำในข้อความ เช่น โกรธ → burn-fracture, เศร้า → mist-dissolve พิมพ์ต่อท้ายข้อความเพื่อจำลองกรณีต่าง ๆ: `#fam=<ชื่อตระกูล>` = บังคับตระกูล, `#ssense` = โหมด ssense-only, `#noreflect` = ไม่มี reflectionMessage, `#v2` = ไม่มี visualFamily (ทดสอบ fallback), `#fail` = backend error

## สิ่งที่ frontend ใช้จาก backend

`POST /api/generate` body `{ "text": "..." }` (ส่งแค่ข้อความ **ไม่ส่ง art style**)

| ฟิลด์ | ใช้ทำอะไร |
|---|---|
| `analysis.text` | ข้อความบนโปสเตอร์ (หัวเรื่องใหญ่ตัดด้วยกฎตายตัวใน `src/lib/thaiText.js` ไม่ได้ให้ AI เลือก) |
| `analysis.positiveWords / negativeWords` | แสดงเป็น "WORDS DETECTED BY S-SENSE" เฉพาะเมื่อ API ส่งคำมา |
| `analysis.polarity / mood / score` | **ไม่แสดงใน UI** |
| `visual.palette` | สีออโรร่า ริบบิ้น และแสง |
| `visual.blur` | ความฟุ้งของออโรร่า และแสงเรืองรอบตัวอักษร |
| `visual.fontWeight` | น้ำหนักตัวอักษรหัวเรื่อง (Noto Sans Thai, variable 100–900) |
| `visual.flowSpeed` | ความเร็วการเคลื่อนไหว: `0.15 + flowSpeed × 1.2` |
| `visual.letterSpacing` | ระยะห่างตัวอักษร (จำกัดไว้ไม่เกิน 0.14em เพื่อไม่ให้สระและวรรณยุกต์ไทยแยกออกจากตัวพยัญชนะ) |
| `visual.layerCount` | จำนวนริบบิ้น (≈ 2.2 เส้นต่อ layer สูงสุด 9 เส้น) |
| `visual.distortion` | การบิดของริบบิ้น และเงาสีที่สั่นไหวบนหัวเรื่อง |

## โครงไฟล์

```
src/
  App.jsx                      state หลัก, generate, save PNG
  components/                  Header, Splash, MessageComposer, StyleSelector, ResultPage,
                               ArtworkCanvas, ArtworkToolbar, Alternates, ExampleGallery, Reveal
  lib/api.js                   เรียก /api/generate (ไม่มี API key อยู่ในนี้)
  lib/posterRenderer.js        วาดโปสเตอร์ทั้งหมดลง canvas เดียว
  lib/thaiText.js              ตัดคำไทย, เลือกหัวเรื่อง, ตัดบรรทัด
  lib/presets.js               ภาพตัวอย่างและ Gallery (ติดป้าย SAMPLE / EXAMPLE ชัดเจน)
dev/mock-server.mjs            backend ปลอมสำหรับ dev
```

## Acceptance checklist (ทดสอบกับ mock backend แล้ว)

- [x] ไม่มีส่วน Emotion Tone ไม่มีเปอร์เซ็นต์ และไม่ให้ผู้ใช้เลือกอารมณ์เอง
- [x] ขั้นตอนเหลือแค่ `01 WRITE YOUR FEELING` → `02 CHOOSE AN ART STYLE`
- [x] ปุ่ม GENERATE ส่ง POST ไป `/api/generate` พร้อมข้อความ
- [x] สีของโปสเตอร์เปลี่ยนตามผลจาก backend ทั้ง positive, negative และ mixed
- [x] โปสเตอร์ขยับจริง ไม่ใช่สลับรูปนิ่ง (ทดสอบแล้วว่าภาพเปลี่ยนทุกเฟรมตอนเล่น)
- [x] ตัวอักษรไทยแสดงถูกต้อง ไม่ขึ้นเป็นกล่องสี่เหลี่ยม
- [x] กด Pause แล้วภาพหยุดนิ่ง (ทดสอบแล้วว่าเฟรมไม่เปลี่ยน) และ Save PNG ได้ภาพขนาด 1080×1440 ตรงกับเฟรมที่หยุดไว้ รวมตัวอักษรด้วย
- [x] ถ้า API error จะขึ้นข้อความแจ้ง ไม่เอาผลปลอมมาแทน และยังเก็บภาพเดิมไว้
- [x] ไม่มี API key อยู่ฝั่ง React
- [x] ภาพตัวอย่างและ Gallery ติดป้าย SAMPLE / EXAMPLE ไว้ทั้งบนหน้าเว็บและบนตัวโปสเตอร์
- [x] Regenerate สุ่มองค์ประกอบใหม่โดยใช้ผลวิเคราะห์เดิม ไม่เรียก AI ซ้ำ
- [x] รองรับ `prefers-reduced-motion` (เริ่มต้นแบบหยุดนิ่ง) และจอแคบเรียงเป็นคอลัมน์เดียว

**ยังไม่ได้ทดสอบ:** การต่อกับ backend ตัวจริง ให้ทดสอบด้วย 3 ข้อความใน md ข้อ 10 ตอนรวมงาน

## Fonts
Noto Sans Thai, Noto Serif Thai, Jost และ Cormorant Garamond ทั้งหมดเป็น SIL Open Font License ติดตั้งผ่าน `@fontsource` จึงใช้งานได้แม้ไม่มีอินเทอร์เน็ต
