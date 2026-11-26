import { useEffect, useRef, useState } from "react";

const SHOW_MS = 2000;
const FADE_MS = 650;

/** 2-second intro. Click anywhere to skip. */
export default function Splash({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const t1 = setTimeout(() => setLeaving(true), SHOW_MS);
    const t2 = setTimeout(() => doneRef.current(), SHOW_MS + FADE_MS);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const skip = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => doneRef.current(), FADE_MS);
  };

  return (
    <div className={`splash ${leaving ? "is-leaving" : ""}`} onClick={skip} role="presentation">
      <div className="splash-aura" aria-hidden="true">
        <span /><span /><span />
      </div>
      <div className="splash-inner">
        <div className="splash-mark" aria-label="EMOTYPE">
          <span>EM</span>
          <span className="splash-o">O</span>
          <span>TYPE</span>
        </div>
        <p className="splash-sub">Emotion × Typography</p>
        <p className="splash-tag">เมื่อความรู้สึกกลายเป็นศิลปะผ่านตัวอักษร</p>
        <span className="splash-bar" aria-hidden="true"><i /></span>
      </div>
      <span className="splash-skip">click to skip</span>
    </div>
  );
}
