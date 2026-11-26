import { useEffect, useRef } from "react";
import { renderStill } from "../lib/posterRenderer.js";

function AltThumb({ input, seed }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) renderStill(ref.current, { ...input, seed }, 3.2);
  }, [input, seed]);
  return <canvas ref={ref} width={150} height={200} aria-hidden="true" />;
}

/** 3 compositions of the SAME analysis (different seeds) — no extra AI call. */
export default function Alternates({ input, seeds, active, onPick }) {
  if (!input || !seeds?.length) return null;
  return (
    <div className="alternates">
      <span className="alt-label">ALTERNATE VERSIONS</span>
      <div className="alt-row">
        {seeds.map((s, i) => (
          <button
            key={s}
            type="button"
            className={`alt-item ${s === active ? "is-active" : ""}`}
            onClick={() => onPick(s)}
            aria-label={`เวอร์ชัน ${i + 1}`}
            aria-pressed={s === active}
          >
            <AltThumb input={input} seed={s} />
            <span>V{i + 1}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
