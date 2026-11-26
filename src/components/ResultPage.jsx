import { useEffect, useMemo, useRef, useState } from "react";
import { thaiWords } from "../lib/thaiText.js";
import { readReflection, describeVisual, NEUTRAL_NOTICE, HINT_LABELS } from "../lib/reflection.js";
import { normalizeVisual } from "../lib/posterRenderer.js";

const reduce =
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
const pad = (n) => String(n).padStart(2, "0");

/**
 * Result page: AI Reflection → your EMOTYPE → gallery.
 * Steps appear one by one; "A Gentle Reflection" only exists when the backend
 * sends `reflectionMessage`.
 */
export default function ResultPage({ text, result, error, onBack, onPosterShown, poster, gallery, instant = false }) {
  const R = useMemo(() => (result ? readReflection(result) : null), [result]);
  const v = useMemo(() => (result ? normalizeVisual(result.visual) : null), [result]);

  // ordered steps for this response
  const steps = useMemo(() => {
    if (!R) return [];
    return ["notice", ...(R.reflectionMessage ? ["reflection"] : []), "art", "poster"];
  }, [R]);
  const total = steps.length;

  const [shown, setShown] = useState(instant && result ? 99 : 0); // how many steps are visible
  const [minDone, setMinDone] = useState(reduce || instant);
  const refs = useRef({});
  const userScrolled = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setMinDone(true), 1400);
    return () => clearTimeout(t);
  }, []);

  // reveal steps one by one once the real result has arrived
  useEffect(() => {
    if (!result || !minDone || shown >= total) return;
    if (reduce || instant) return setShown(99);
    const timers = steps.map((_, i) => setTimeout(() => setShown(i + 1), 250 + i * 950));
    return () => timers.forEach(clearTimeout);
  }, [result, minDone]); // eslint-disable-line react-hooks/exhaustive-deps

  // auto-scroll, yielding to the user's own scrolling until the artwork
  useEffect(() => {
    if (shown >= total) return;
    const mark = () => (userScrolled.current = true);
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
    };
  }, [shown, total]);

  useEffect(() => {
    const posterShown = total > 0 && shown >= total;
    onPosterShown?.(posterShown);
    if (shown < 1 || instant) return;
    const key = steps[Math.min(shown, total) - 1];
    const isPoster = key === "poster";
    if (isPoster || !userScrolled.current) {
      refs.current[key]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: isPoster ? "start" : "center" });
    }
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOn = (key) => steps.indexOf(key) > -1 && shown > steps.indexOf(key);
  const num = (key) => pad(steps.indexOf(key) + 1);
  const words = thaiWords(text);

  const status = error
    ? "ยังอ่านความรู้สึกไม่ได้"
    : !result
      ? "กำลังฟังสิ่งที่คุณเขียน…"
      : "นี่คือสิ่งที่เราเห็นในข้อความของคุณ";

  return (
    <div className="result-page">
      <div className="result-top">
        <button type="button" className="back-btn" onClick={onBack}>← เขียนใหม่</button>
      </div>

      <section id="reflection" className="reflection">
        {/* ---------- header ---------- */}
        <header className="reflect-head">
          <span className={`reflect-orb ${result || error ? "is-calm" : ""}`} aria-hidden="true" />
          <div>
            <p className="reflect-kicker">
              AI REFLECTION
              {R && <span className="mode-tag">{R.hybrid ? "S-SENSE + PATHUMMA" : "S-SENSE ONLY"}</span>}
            </p>
            <p className="reflect-status">{status}</p>
          </div>
        </header>

        {/* two clearly labelled blocks: what the user wrote vs. the artwork's title */}
        <div className={`head-cards ${R?.artworkTitle ? "has-title" : ""}`}>
          <div className="head-card head-card--words">
            <span className="head-label">YOUR WORDS · ข้อความของคุณ</span>
            <p className="head-words">
              “<span className={`scan ${result || error ? "is-done" : ""}`}>
                {words.map((w, i) => <span key={i} style={{ "--i": i }}>{w}</span>)}
              </span>”
            </p>
          </div>
          {R?.artworkTitle && (
            <div className="head-card head-card--title">
              <span className="head-label">ARTWORK TITLE · ชื่อผลงาน</span>
              <p className="head-title">{R.artworkTitle}</p>
              <span className="head-note">ชื่อที่ระบบตั้งให้ผลงานชิ้นนี้</span>
            </div>
          )}
        </div>

        {error && (
          <div className="reflect-error" role="alert">
            <p>{error}</p>
            <button type="button" onClick={onBack}>← กลับไปแก้ข้อความ</button>
          </div>
        )}

        {!result && !error && (
          <p className="muted waiting">
            กำลังส่งข้อความให้ AI4Thai วิเคราะห์<span className="dots"><i>.</i><i>.</i><i>.</i></span>
          </p>
        )}

        {R && (
          <>
            {/* ---------- WHAT WE NOTICE ---------- */}
            <section className={`rstep ${isOn("notice") ? "is-on" : ""}`} ref={(el) => (refs.current.notice = el)}>
              <h3><span>{num("notice")}</span>/ WHAT WE NOTICE</h3>
              {R.hybrid && R.interpretation ? (
                <>
                  <p className="notice-lead">{R.interpretation}</p>
                  <p className="reflect-note">การตีความโดย Pathumma (AI4Thai) อาจไม่ตรงกับความรู้สึกจริงของคุณเสมอไป</p>
                </>
              ) : (
                <p className="notice-neutral">{NEUTRAL_NOTICE}</p>
              )}
              {(R.positiveWords.length > 0 || R.negativeWords.length > 0) && (
                <div className="notice-cues">
                  <span className="cue-label">คำที่ S-Sense พบ</span>
                  {R.negativeWords.map((w) => <span key={`n${w}`} className="cue cue--neg">− {w}</span>)}
                  {R.positiveWords.map((w) => <span key={`p${w}`} className="cue">+ {w}</span>)}
                </div>
              )}
            </section>

            {/* ---------- A GENTLE REFLECTION (only if sent) ---------- */}
            {R.reflectionMessage && (
              <section className={`rstep ${isOn("reflection") ? "is-on" : ""}`} ref={(el) => (refs.current.reflection = el)}>
                <h3><span>{num("reflection")}</span>/ A GENTLE REFLECTION</h3>
                <blockquote className="gentle">“{R.reflectionMessage}”</blockquote>
              </section>
            )}

            {/* ---------- TRANSLATING INTO ART (data.visual.*) ---------- */}
            <section className={`rstep ${isOn("art") ? "is-on" : ""}`} ref={(el) => (refs.current.art = el)}>
              <h3><span>{num("art")}</span>/ TRANSLATING INTO ART</h3>
              <div className="art-line">
                <span className="var-swatches">
                  {v.palette.map((c, i) => <i key={i} style={{ background: toHex(c), "--i": i }} title={toHex(c)} />)}
                </span>
                <div>
                  <p className="art-name">{R.familyName || "Aurora Typography"}</p>
                  <p className="art-desc">{R.familyTh || describeVisual(v)}</p>
                </div>
              </div>
              <details className="var-details">
                <summary>ดูค่าตัวแปรภาพทั้งหมด</summary>
                {R.family && (
                  <div className="presets">
                    <div className="preset"><span>visual family</span><b>{R.family}</b></div>
                    <div className="preset"><span>material · shaderPreset</span><b>{R.shaderPreset || "—"}</b></div>
                    <div className="preset"><span>motion · motionPreset</span><b>{R.motionPreset || "—"}</b></div>
                    <div className="preset"><span>typography · typographyPreset</span><b>{R.typographyPreset || "—"}</b></div>
                  </div>
                )}
                {R.renderHints && (
                  <div className="hints">
                    <p className="hints-title">renderHints <span>(ค่าออกแบบเอฟเฟกต์ 0–1 ไม่ใช่คะแนนทางจิตวิทยา)</span></p>
                    {Object.keys(HINT_LABELS).map((k) =>
                      Number.isFinite(Number(R.renderHints[k])) ? (
                        <div className="hint" key={k}>
                          <span>{HINT_LABELS[k]}</span>
                          <i><em style={{ width: `${Math.round(Math.min(1, Math.max(0, Number(R.renderHints[k]))) * 100)}%` }} /></i>
                          <b>{Number(R.renderHints[k]).toFixed(2)}</b>
                        </div>
                      ) : null
                    )}
                  </div>
                )}
                <div className="vars">
                  <div className="var"><span className="var-k">flowSpeed · การไหล</span><b>{v.flowSpeed}</b></div>
                  <div className="var"><span className="var-k">blur · ความฟุ้ง</span><b>{v.blur}px</b></div>
                  <div className="var"><span className="var-k">fontWeight · น้ำหนักอักษร</span><b>{result.visual.fontWeight ?? "—"}</b></div>
                  <div className="var"><span className="var-k">letterSpacing · ระยะอักษร</span><b>{result.visual.letterSpacing ?? "—"}</b></div>
                  <div className="var"><span className="var-k">distortion · การบิดตัว</span><b>{v.distortion}</b></div>
                </div>
              </details>
            </section>
          </>
        )}
      </section>

      {/* ---------- YOUR EMOTYPE ---------- */}
      {R && (
        <section id="your-emotype" className={`rstep poster-step ${isOn("poster") ? "is-on" : ""}`} ref={(el) => (refs.current.poster = el)}>
          <h3><span>{num("poster")}</span>/ YOUR EMOTYPE</h3>
          {isOn("poster") && poster}
        </section>
      )}

      {/* ---------- GALLERY (continues after the artwork) ---------- */}
      {R && isOn("poster") && gallery}
    </div>
  );
}
