// One labelled row of examples in the style guide. column: stack them (for wide things like alerts).
export default function Demo({ label, column = false, children }) {
  return (
    <div className="sg-demo">
      <p className="sg-demo__label">{label}</p>
      <div className={`sg-demo__items${column ? ' sg-demo__items--column' : ''}`}>{children}</div>
    </div>
  );
}
