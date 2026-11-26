const Icon = ({ d }) => (
  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

const PAUSE = "M9 6v12M15 6v12";
const PLAY = "M8 5.5v13l10-6.5z";
const SAVE = "M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14";
const REGEN = "M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6";

export default function ArtworkToolbar({ paused, onTogglePause, onSave, onRegenerate, disabled, saving }) {
  return (
    <div className="toolbar" role="toolbar" aria-label="ควบคุมงานศิลปะ">
      <button type="button" onClick={onTogglePause} disabled={disabled} aria-pressed={paused}>
        <Icon d={paused ? PLAY : PAUSE} />
        {paused ? "PLAY" : "PAUSE"}
      </button>
      <button type="button" onClick={onSave} disabled={disabled || saving}>
        <Icon d={SAVE} />
        {saving ? "SAVING…" : "SAVE PNG"}
      </button>
      <button type="button" onClick={onRegenerate} disabled={disabled} title="สุ่มองค์ประกอบใหม่ ใช้ผลวิเคราะห์เดิม ไม่เรียก AI ซ้ำ">
        <Icon d={REGEN} />
        REGENERATE
      </button>
    </div>
  );
}
