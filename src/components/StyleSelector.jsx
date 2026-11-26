// Art style is a visual choice only. It is NEVER sent to the backend and
// never used as an emotional hint for AI analysis.
const STYLES = [
  { id: "fluid", name: "Fluid", ready: true },
  { id: "glitch", name: "Glitch", ready: false },
  { id: "minimal", name: "Minimal", ready: false },
  { id: "layered", name: "Layered", ready: false }
];

export default function StyleSelector({ value, onChange }) {
  return (
    <section className="step" aria-labelledby="step-style">
      <div className="step-head">
        <h2 id="step-style"><span className="step-no">02</span>CHOOSE AN ART STYLE</h2>
      </div>
      <div className="styles" role="radiogroup" aria-labelledby="step-style">
        {STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={value === s.id}
            aria-disabled={!s.ready}
            className={`style-tile style-${s.id} ${value === s.id ? "is-selected" : ""} ${s.ready ? "" : "is-soon"}`}
            onClick={() => s.ready && onChange(s.id)}
            title={s.ready ? s.name : `${s.name} — เร็ว ๆ นี้`}
          >
            <span className="style-thumb" aria-hidden="true" />
            <span className="style-name">{s.name}</span>
            {!s.ready && <span className="style-soon">SOON</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
