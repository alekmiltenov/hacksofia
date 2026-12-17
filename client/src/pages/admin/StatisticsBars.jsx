import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../ui/Button.jsx';

const SHORT_LENGTH = 10;

// One bar per row, with its numbers written out beside it. Bars start at zero and the longest fills the row.
// A long list shows its first rows until the button asks for the rest.
// rows: [{ key, label, valueText, detail?, value }]; `value` sets the bar's length.
export default function StatisticsBars({ rows }) {
  const { t } = useTranslation();
  const [isWhole, setIsWhole] = useState(false);
  const longest = Math.max(...rows.map((row) => row.value));

  return (
    <>
      <ol className="admin-statistics__bars">
        {(isWhole ? rows : rows.slice(0, SHORT_LENGTH)).map((row) => (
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
      {!isWhole && rows.length > SHORT_LENGTH && (
        <Button variant="outline" size="s" className="admin-statistics__show-all" onClick={() => setIsWhole(true)}>
          {t('admin.statistics.showAll', { count: rows.length })}
        </Button>
      )}
    </>
  );
}
