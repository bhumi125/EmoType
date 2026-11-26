import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { POSTER_W, POSTER_H, drawPoster, speedFactor } from "../lib/posterRenderer.js";

const FRAME_MS = 1000 / 30; // animation frame budget (30 fps)

/**
 * Animated poster. Everything is drawn into this single canvas, so the PNG
 * saved while paused is exactly the frame on screen (background + type).
 */
const ArtworkCanvas = forwardRef(function ArtworkCanvas({ scene, paused, busy, suspended = false }, ref) {
  const canvasRef = useRef(null);
  const timeRef = useRef(2.5);
  // `suspended` = hidden behind splash / reflection: stop the loop to save CPU
  const stopped = paused || suspended;
  const pausedRef = useRef(stopped);
  pausedRef.current = stopped;

  useImperativeHandle(ref, () => ({
    getCanvas: () => canvasRef.current,
    /** Resolve a PNG blob of the frame currently displayed. */
    toPngBlob() {
      return new Promise((resolve, reject) => {
        const c = canvasRef.current;
        if (!c) return reject(new Error("no canvas"));
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("capture failed"))), "image/png");
      });
    }
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !scene) return;
    const ctx = canvas.getContext("2d");

    // always show the current moment (paused / off-screen still shows a frame)
    drawPoster(ctx, scene, timeRef.current);
    if (stopped) return; // freeze: drawn once above

    // Performance (same look): draw at most 30 fps, and stop drawing while the
    // poster is scrolled off-screen or the browser tab is hidden.
    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let onScreen = true;
    const canRun = () => !pausedRef.current && onScreen && document.visibilityState === "visible";

    const frame = (now) => {
      raf = 0;
      if (!canRun()) return;
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < FRAME_MS - 2) return; // 30 fps cap (also on 120 Hz screens)
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      lastDraw = now;
      timeRef.current += dt * speedFactor(scene.v);
      drawPoster(ctx, scene, timeRef.current);
    };
    const start = () => {
      if (raf || !canRun()) return;
      last = performance.now(); // resume without a time jump
      raf = requestAnimationFrame(frame);
    };

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver((entries) => {
            onScreen = entries[0]?.isIntersecting ?? true;
            start();
          })
        : null;
    io?.observe(canvas);
    document.addEventListener("visibilitychange", start);
    start();

    return () => {
      cancelAnimationFrame(raf);
      io?.disconnect();
      document.removeEventListener("visibilitychange", start);
    };
  }, [scene, stopped]);

  return (
    <div className={`poster ${busy ? "is-busy" : ""}`}>
      <canvas
        ref={canvasRef}
        width={POSTER_W}
        height={POSTER_H}
        role="img"
        aria-label={scene ? `โปสเตอร์ศิลปะตัวอักษรจากข้อความ: ${scene.text.full}` : "โปสเตอร์"}
      />
      {busy && (
        <div className="poster-busy" role="status">
          <span className="spinner" aria-hidden="true" />
          กำลังส่งข้อความให้ AI4Thai วิเคราะห์…
        </div>
      )}
    </div>
  );
});

export default ArtworkCanvas;
