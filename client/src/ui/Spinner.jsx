import { useTranslation } from 'react-i18next';
import './Spinner.css';

// label={null} makes it decoration only (Button uses that, because it already says it's busy).
export default function Spinner({ label, size = 'm', className = '', ...props }) {
  const { t } = useTranslation();
  const text = label === undefined ? t('common.loading') : label;
  return (
    <span {...props} className={`ui-spinner ui-spinner--${size} ${className}`} role={text ? 'status' : undefined}>
      <i />
      <i />
      <i />
      {text && <span className="visually-hidden">{text}</span>}
    </span>
  );
}
