import { useState } from "react";
import { readDebug } from "../lib/reflection.js";
import { fontDebug } from "../lib/fontRegistry.js";

/**
 * Dev-only diagnostics (Visual Renderer Contract v3 §Demo 2).
 * Visible with `npm run dev`, or with ?debug in a built app. Never part of
 * the artwork or the main Reflection page.
 */
export default function DebugPanel({ result, legacy, onLegacyChange, fontPreset, scene }) {
  const [open, setOpen] = useState(false);
  const d = result ? readDebug(result) : null;
  const row = (k, val) => (
    <tr key={k}>
      <th>{k}</th>
      <td>{typeof val === "object" ? <code>{JSON.stringify(val)}</code> : String(val)}</td>
    </tr>
  );

  return (
    <div className={`debug-dock ${open ? "is-open" : ""}`}>
      <button type="button" className="debug-toggle" onClick={() => setOpen((o) => !o)}>
        {open ? "✕ DEBUG" : "DEBUG"}
      </button>
      {open && (
        <div className="debug-body">
          <p className="debug-note">dev only · ไม่แสดงให้ผู้ใช้ทั่วไป</p>
          <label className="debug-switch">
            <input type="checkbox" checked={legacy} onChange={(e) => onLegacyChange(e.target.checked)} />
            เทียบกับ renderer เดิม (legacy aurora)
          </label>
          {!d ? (
            <p className="debug-note">ยังไม่มีผลจาก backend — กด Generate ก่อน</p>
          ) : (
            <>
              <table>
                <tbody>
                  {row("mode", d.mode)}
                  {row("primaryEmotion", d.primaryEmotion)}
                  {row("secondaryEmotion", d.secondaryEmotion)}
                  {row("relationship", d.relationship)}
                  {row("reflectionSource", d.reflectionSource)}
                  {row("visualFamily", d.visualFamily)}
                  {row("familySource", d.familySource)}
                  {row("secondaryFamily", d.secondaryFamily)}
                  {row("blendMode", d.blendMode)}
                  {row("shaderPreset", d.shaderPreset)}
                  {row("motionPreset", d.motionPreset)}
                  {row("typographyPreset", d.typographyPreset)}
                  {row("compositionPreset", d.compositionPreset)}
                  {row("modifiers", d.modifiers)}
                  {row("renderHints", d.renderHints)}
                  {row("fieldSources", d.fieldSources)}
                  {row("emotionProfile", d.emotionProfile)}
                  {row("visualMetaphor", d.visualMetaphor)}
                  {(() => { const f = fontDebug(fontPreset, result?.analysis?.primaryEmotion); return [row("font · preset", f.preset), row("font · main", f.main), row("font · accent", f.accent)]; })()}
                  {row("visual.flowSpeed", result?.visual?.flowSpeed ?? "—")}
                  {scene && row("effectiveBackgroundFlow", `${scene.bgFlow?.toFixed(2)} (×${scene.bgBoost}${scene.bgApplies ? "" : " · speed unchanged"})`)}
                  {scene && row("background pattern", scene.bgPattern)}
                  {row("visual.style (legacy, not used)", d.legacyStyle)}
                </tbody>
              </table>
              <details>
                <summary>raw JSON</summary>
                <pre>{JSON.stringify(result, null, 2)}</pre>
              </details>
            </>
          )}
        </div>
      )}
    </div>
  );
}
