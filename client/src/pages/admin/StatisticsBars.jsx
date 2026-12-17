// One bar per row, with its numbers written out beside it. Bars start at zero and the longest fills the row.
// rows: [{ key, label, valueText, detail?, value }]; `value` sets the bar's length.
export default function StatisticsBars({ rows }) {
  const longest = Math.max(...rows.map((row) => row.value));

  return (
    <ol className="admin-statistics__bars">
      {rows.map((row) => (
        <li key={row.key} className="admin-statistics__bar-row">
          <p className="admin-statistics__bar-head">
            <span>{row.label}</span>
            <b>{row.valueText}</b>
          </p>
          {row.detail && <p className="admin-statistics__detail">{row.detail}</p>}
          <span className="admin-statistics__track" aria-hidden="true">
            <span className="admin-statistics__fill" style={{ width: `${longest > 0 ? (row.value / longest) * 100 : 0}%` }} />
          </span>
        </li>
      ))}
    </ol>
  );
}
