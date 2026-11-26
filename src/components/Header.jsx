/** Top-right nav. Gallery lives after the artwork, so it is only reachable once a result exists. */
export function Header({ view, hasResult, onCreate, onJump }) {
  return (
    <header className="site-header">
      <nav aria-label="หลัก">
        <button type="button" className={view === "input" ? "is-active" : ""} onClick={onCreate}>CREATE</button>
        {view === "result" && (
          <button type="button" onClick={() => onJump("reflection")}>REFLECTION</button>
        )}
        <button
          type="button"
          onClick={() => onJump("gallery")}
          disabled={!hasResult}
          title={hasResult ? "" : "สร้างงานก่อน แล้ว Gallery จะต่อจากรูปของคุณ"}
        >
          GALLERY
        </button>
      </nav>
    </header>
  );
}

export function VerticalRail() {
  return (
    <aside className="rail" aria-hidden="true">
      <div className="rail-kana">エモタイプ</div>
      <span className="rail-line" />
      <ul className="rail-words">
        <li>TEXT</li>
        <li>EMOTION</li>
        <li>TYPOGRAPHY</li>
        <li>EXPRESSION</li>
      </ul>
      <span className="rail-line rail-line--long" />
      <div className="rail-version">EMOTYPE<br />V1.0</div>
    </aside>
  );
}

export function Brand() {
  return (
    <div className="brand">
      <h1 className="wordmark" aria-label="EMOTYPE">
        <span aria-hidden="true">EM</span>
        <span className="wordmark-o" aria-hidden="true">O</span>
        <span aria-hidden="true">TYPE</span>
      </h1>
      <p className="brand-sub">Emotion × Typography</p>
      <p className="brand-tag">เมื่อความรู้สึกกลายเป็นศิลปะผ่านตัวอักษร</p>
    </div>
  );
}
