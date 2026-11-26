import { glen } from "../lib/thaiText.js";

export const MAX_CHARS = 200;

export default function MessageComposer({ value, onChange, onSubmit, disabled, inputRef }) {
  const count = glen(value);
  const over = count > MAX_CHARS;
  return (
    <section className="step" aria-labelledby="step-write">
      <div className="step-head">
        <h2 id="step-write"><span className="step-no">01</span>WRITE YOUR FEELING</h2>
        <span className={`counter ${over ? "is-over" : ""}`} aria-live="polite">
          {count} / {MAX_CHARS}
        </span>
      </div>
      <textarea
        ref={inputRef}
        className="composer"
        value={value}
        rows={3}
        placeholder={"เช่น ฉันโอเค\nแค่วันนี้เหนื่อยมากหน่อย"}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") onSubmit();
        }}
        disabled={disabled}
        aria-describedby="composer-hint"
      />
      <p id="composer-hint" className={`hint ${over ? "is-error" : ""}`}>
        {over
          ? `ยาวเกินไป ${count - MAX_CHARS} ตัวอักษร — โปสเตอร์รับได้ไม่เกิน ${MAX_CHARS}`
          : "พิมพ์ความรู้สึกเป็นภาษาไทย ระบบอ่านเฉพาะข้อความนี้ · Ctrl + Enter เพื่อสร้าง"}
      </p>
    </section>
  );
}
