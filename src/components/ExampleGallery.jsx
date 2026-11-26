import { useEffect, useRef } from "react";
import { renderStill } from "../lib/posterRenderer.js";
import { EXAMPLES } from "../lib/presets.js";
import Reveal from "./Reveal.jsx";

function Thumb({ example, index, fontsReady }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!fontsReady || !ref.current) return;
    // draw only when the thumbnail is about to scroll into view
    const el = ref.current;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        renderStill(
          el,
          { analysis: { text: example.text }, visual: example.visual, seed: 101 + index * 37, label: "EXAMPLE" },
          3 + index
        );
      },
      { rootMargin: "300px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [fontsReady, example, index]);
  return <canvas ref={ref} width={300} height={400} aria-hidden="true" />;
}

/**
 * Gallery — continues after the mapped artwork.
 * Future (P2 in md): the user's saved collection + share to story/post.
 * For now it shows clearly-labelled example works only.
 */
export default function ExampleGallery({ fontsReady, onUse }) {
  return (
    <section id="gallery" className="section gallery">
      <Reveal as="h2" className="section-title">GALLERY <span>/ COLLECTION</span></Reveal>

      <Reveal className="collection-soon" delay={80}>
        <div>
          <p className="collection-title">คอลเลกชันงานของคุณ</p>
          <p className="muted small">เร็ว ๆ นี้ — เก็บผลงาน EMOTYPE ที่เคยสร้างไว้ดูย้อนหลัง และโพสต์ลงฟีด (แชร์ลงสตอรี่ใช้ปุ่มใต้ภาพได้แล้ว)</p>
        </div>
        <div className="share-soon" aria-label="ฟีเจอร์ที่กำลังพัฒนา">
          <button type="button" disabled>SAVE TO COLLECTION <i>SOON</i></button>
          <button type="button" disabled>POST <i>SOON</i></button>
        </div>
      </Reveal>

      <Reveal as="p" className="muted small gallery-note" delay={140}>
        EXAMPLE WORKS · ตัวอย่างงาน พาเลตต์ตั้งค่าไว้ล่วงหน้า ไม่ได้มาจากการวิเคราะห์ของ AI · กดเพื่อใช้ข้อความนี้
      </Reveal>
      <div className="gallery-row">
        {EXAMPLES.map((ex, i) => (
          <Reveal key={ex.text} delay={i * 90}>
            <button type="button" className="gallery-item" onClick={() => onUse(ex.text)}>
              <Thumb example={ex} index={i} fontsReady={fontsReady} />
              <span className="gallery-tag">EXAMPLE {String(i + 1).padStart(2, "0")}</span>
              <span className="gallery-text">{ex.text}</span>
            </button>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
