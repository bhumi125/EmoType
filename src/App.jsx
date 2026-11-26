import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Header, VerticalRail, Brand } from "./components/Header.jsx";
import MessageComposer, { MAX_CHARS } from "./components/MessageComposer.jsx";
import StyleSelector from "./components/StyleSelector.jsx";
import ArtworkCanvas from "./components/ArtworkCanvas.jsx";
import ArtworkToolbar from "./components/ArtworkToolbar.jsx";
import Alternates from "./components/Alternates.jsx";
import ExampleGallery from "./components/ExampleGallery.jsx";
import Splash from "./components/Splash.jsx";
import ResultPage from "./components/ResultPage.jsx";
import Reveal from "./components/Reveal.jsx";
import DebugPanel from "./components/DebugPanel.jsx";
import { generateEmotype } from "./lib/api.js";
import { createScene, ensurePosterFonts, parseFamily } from "./lib/posterRenderer.js";
import { loadArtworkFonts, artworkFontsSettled, artworkFontKey, loadedFontCredits } from "./lib/fontRegistry.js";
import { newSeed } from "./lib/seededRandom.js";
import { glen } from "./lib/thaiText.js";
import { readReflection } from "./lib/reflection.js";
import { shareStory } from "./lib/story.js";

const prefersReducedMotion =
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
const debug = import.meta.env.DEV || params.has("debug");
const skipSplash = params.has("nosplash") || prefersReducedMotion;
// Background Motion experiment (Burn Fracture only): ?bgBoost=1.6&bgPattern=rupture — dev/testing
const BG_MOTION = {
  ...(params.get("bgBoost") ? { boost: Number(params.get("bgBoost")) } : {}),
  ...(params.get("bgPattern") ? { pattern: params.get("bgPattern") } : {})
};
const scrollTop = () => window.scrollTo({ top: 0, behavior: "auto" });

export default function App() {
  const [showSplash, setShowSplash] = useState(!skipSplash);
  const [view, setView] = useState("input"); // input → result
  const [text, setText] = useState("");
  const [style, setStyle] = useState("fluid");
  const [error, setError] = useState("");
  const [job, setJob] = useState(null); // { id, text, result, error } — result is the real backend payload
  const [posterShown, setPosterShown] = useState(false);
  const [legacy, setLegacy] = useState(false); // debug: compare with the old aurora renderer
  const [fontTick, setFontTick] = useState(0); // bumps when artwork fonts finish loading
  const [instant, setInstant] = useState(false); // returning to a finished result
  const [seed, setSeed] = useState(1);
  const [altSeeds, setAltSeeds] = useState([]);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [fontsReady, setFontsReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const [showUp, setShowUp] = useState(false);
  const canvasApi = useRef(null);
  const inputRef = useRef(null);
  const requestId = useRef(0);

  useEffect(() => {
    ensurePosterFonts().then(() => setFontsReady(true));
  }, []);

  const result = job?.result || null;
  const sceneInput = useMemo(
    () => {
      if (!result) return null;
      const R = readReflection(result);
      return {
        analysis: result.analysis,
        visual: result.visual,
        title: R.artworkTitle,
        legacy,
        label: R.hybrid ? "AI4Thai S-Sense + Pathumma × EMOTYPE" : "AI4Thai S-Sense × EMOTYPE mapping"
      };
    },
    [result, legacy]
  );
  // load the expressive artwork font for this typographyPreset (Font Registry);
  // the poster is redrawn when it arrives, Noto Sans Thai is used until then / on failure
  const artPreset = result ? parseFamily(result.visual)?.typo || "" : "";
  const artEmotion = result?.analysis?.primaryEmotion || ""; // fear → per-emotion font pair
  useEffect(() => {
    if (!artPreset) return;
    let alive = true;
    let lastKey = "";
    // redraw only when the load state actually changed (timeout → still Noto;
    // a font that finishes later → redraw again with the real font)
    const bump = () => {
      const key = artworkFontKey(artPreset, artEmotion);
      if (!alive || key === lastKey) return;
      lastKey = key;
      setFontTick((n) => n + 1);
    };
    loadArtworkFonts(artPreset, 8000, artEmotion).then(bump);
    artworkFontsSettled(artPreset, artEmotion).then(bump);
    return () => {
      alive = false;
    };
  }, [artPreset, artEmotion]);

  const scene = useMemo(
    () => (fontsReady && sceneInput ? createScene({ ...sceneInput, seed, bgMotion: BG_MOTION }) : null),
    [fontsReady, sceneInput, seed, fontTick] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const count = glen(text);
  const loading = Boolean(job && !job.result && !job.error);

  const handleGenerate = useCallback(async () => {
    const message = text.trim();
    if (!message) {
      setError("พิมพ์ความรู้สึกก่อน แล้วค่อยกด Generate");
      inputRef.current?.focus();
      return;
    }
    if (glen(message) > MAX_CHARS) {
      setError(`ข้อความยาวเกิน ${MAX_CHARS} ตัวอักษร`);
      return;
    }
    setError("");
    const id = ++requestId.current;
    setJob({ id, text: message, result: null, error: "" });
    setPosterShown(false);
    setInstant(false);
    setView("result");
    scrollTop();
    try {
      const payload = await generateEmotype(message);
      if (id !== requestId.current) return; // user went back / started another
      const seeds = [newSeed(), newSeed(), newSeed()];
      setSeed(seeds[0]);
      setAltSeeds(seeds);
      if (!prefersReducedMotion) setPaused(false);
      setJob((j) => (j && j.id === id ? { ...j, result: payload } : j));
    } catch (err) {
      // Never substitute a canned AI result — show why on the result page.
      if (id === requestId.current) setJob((j) => (j && j.id === id ? { ...j, error: err.message || "สร้างงานไม่สำเร็จ" } : j));
    }
  }, [text]);

  const goCreate = useCallback(() => {
    requestId.current++; // ignore any late response
    setJob((j) => (j && !j.result ? null : j)); // drop unfinished/failed jobs, keep finished one for Gallery nav
    setView("input");
    scrollTop();
    setTimeout(() => inputRef.current?.focus(), 80);
  }, []);

  const openResult = useCallback(() => {
    setInstant(true);
    setView("result");
    scrollTop();
  }, []);

  const jumpTo = useCallback(
    (id) => {
      const go = () =>
        document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
      if (view !== "result") {
        openResult();
        setTimeout(go, 120);
      } else go();
    },
    [view, openResult]
  );

  const handleSave = useCallback(async () => {
    if (!canvasApi.current) return;
    setPaused(true); // freeze first: the saved PNG is the frame on screen
    setSaving(true);
    try {
      await new Promise((r) => requestAnimationFrame(() => r()));
      const blob = await canvasApi.current.toPngBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `emotype-${String(seed).slice(-6)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setError("บันทึก PNG ไม่สำเร็จ ลองกด Pause แล้ว Save อีกครั้ง");
    } finally {
      setSaving(false);
    }
  }, [seed]);

  const handleShare = useCallback(async () => {
    const canvas = canvasApi.current?.getCanvas();
    if (!canvas) return;
    setPaused(true); // share exactly the frame on screen
    setSharing(true);
    setShareNote("");
    try {
      await new Promise((r) => requestAnimationFrame(() => r()));
      const how = await shareStory(canvas, `emotype-story-${String(seed).slice(-6)}.png`);
      if (how === "downloaded") setShareNote("อุปกรณ์นี้เปิดหน้าต่างแชร์ไม่ได้ เลยบันทึกรูปขนาดสตอรี่ (9:16) ให้แทน นำไปลงสตอรี่ได้เลย");
      if (how === "shared") setShareNote("ส่งไปที่หน้าต่างแชร์แล้ว");
    } catch {
      setShareNote("แชร์ไม่สำเร็จ ลองอีกครั้ง หรือกด Save PNG แทน");
    } finally {
      setSharing(false);
    }
  }, [seed]);

  // floating ↑ button once the user is below the reflection
  useEffect(() => {
    const onScroll = () => setShowUp(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const applyExample = useCallback(
    (t) => {
      setText(t);
      goCreate();
    },
    [goCreate]
  );

  const posterBlock = (
    <div className="poster-wrap">
      <ArtworkCanvas
        ref={canvasApi}
        scene={scene}
        paused={paused}
        busy={false}
        suspended={showSplash || view !== "result" || !posterShown}
      />
      <ArtworkToolbar
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        onSave={handleSave}
        onRegenerate={() => setSeed(newSeed())}
        disabled={!scene}
        saving={saving}
      />
      <button type="button" className="share-story" onClick={handleShare} disabled={!scene || sharing}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M12 15V8m0 0l-3 3m3-3l3 3" />
        </svg>
        {sharing ? "PREPARING…" : "SHARE TO STORY"}
      </button>
      {shareNote && <p className="share-note" aria-live="polite">{shareNote}</p>}
      {error && view === "result" && <p className="error" role="alert">{error}</p>}
      <p className="art-caption">Motion art · กด Pause เพื่อหยุดภาพ แล้ว Save PNG · Regenerate สุ่มองค์ประกอบใหม่จากผลวิเคราะห์เดิม</p>
      <Alternates input={sceneInput} seeds={altSeeds} active={seed} onPick={setSeed} />
    </div>
  );

  return (
    <div className={`app ${showSplash ? "is-intro" : "is-ready"} view-${view}`}>
      {showSplash && <Splash onDone={() => setShowSplash(false)} />}

      <div className="ambient" aria-hidden="true">
        <span className="amb amb-1" />
        <span className="amb amb-2" />
        <span className="amb amb-3" />
        <span className="amb amb-4" />
      </div>
      <VerticalRail />
      <Header view={view} hasResult={Boolean(result)} onCreate={goCreate} onJump={jumpTo} />

      <main className="page">
        {view === "input" ? (
          /* ---------- Page 1 — Tell me how you feel ---------- */
          <section id="create" className="input-page">
            <div className="enter" style={{ "--e": 0 }}><Brand /></div>
            <div className="enter" style={{ "--e": 1 }}>
              <MessageComposer
                value={text}
                onChange={(v) => { setText(v); if (error) setError(""); }}
                onSubmit={() => !loading && handleGenerate()}
                disabled={loading}
                inputRef={inputRef}
              />
            </div>
            <div className="enter" style={{ "--e": 2 }}>
              <StyleSelector value={style} onChange={setStyle} />
            </div>
            <div className="enter" style={{ "--e": 3 }}>
              <button
                type="button"
                className="cta"
                onClick={handleGenerate}
                disabled={loading}
                data-empty={!(count > 0 && count <= MAX_CHARS)}
              >
                <span className="cta-star" aria-hidden="true">✦</span>
                <span>GENERATE EMOTYPE</span>
                <span className="cta-arrow" aria-hidden="true">→</span>
              </button>
              <div className="feedback" aria-live="polite">
                {error && <p className="error" role="alert">{error}</p>}
                {!error && result && (
                  <p className="note">
                    มีงานล่าสุดอยู่แล้ว —{" "}
                    <button type="button" className="link-btn" onClick={openResult}>
                      กลับไปดูผลงาน
                    </button>
                  </p>
                )}
              </div>
            </div>
          </section>
        ) : (
          /* ---------- Result — Reflection → Your EMOTYPE → Gallery ---------- */
          job && (
            <ResultPage
              key={`${job.id}-${instant}`}
              instant={instant}
              text={job.text}
              result={job.result}
              error={job.error}
              onBack={goCreate}
              onPosterShown={setPosterShown}
              poster={posterBlock}
              gallery={<ExampleGallery fontsReady={fontsReady} onUse={applyExample} />}
            />
          )
        )}

        {view === "result" && showUp && (
          <button
            type="button"
            className="scroll-up"
            onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" })}
            aria-label="เลื่อนกลับขึ้นด้านบน"
          >
            ↑
          </button>
        )}

        <Reveal as="footer" className="site-footer">
          EMOTYPE · AI4Thai Mini Project · ข้อความถูกวิเคราะห์ผ่าน backend ของทีม ไม่มี API key อยู่ในหน้าเว็บนี้
          {fontTick > 0 && loadedFontCredits().length > 0 && (
            <span className="font-credits">ฟอนต์ในงานศิลปะ: {loadedFontCredits().join(" · ")}</span>
          )}
        </Reveal>
      </main>

      {debug && <DebugPanel result={result} legacy={legacy} onLegacyChange={setLegacy} fontPreset={artPreset} fontTick={fontTick} scene={scene} />}
    </div>
  );
}
