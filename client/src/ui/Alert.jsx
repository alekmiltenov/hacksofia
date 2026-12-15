import { useTranslation } from 'react-i18next';
import IconButton from './IconButton.jsx';
import { CloseIcon } from './icons.jsx';
import './Alert.css';

const MARKS = { info: 'i', success: '✓', warning: '!', error: '×' };

// The mark (i ✓ ! ×) shows the tone without colour.
// role={null} drops the role, for alerts inside a live region that already announces them (Toast).
export default function Alert({ tone = 'info', title, children, onDismiss, dismissLabel, role, className = '', ...props }) {
  const { t } = useTranslation();
  const defaultRole = tone === 'error' || tone === 'warning' ? 'alert' : 'status';
  return (
    <div {...props} className={`ui-alert ui-alert--${tone} ${className}`} role={role === undefined ? defaultRole : role}>
      <span className="ui-alert__mark" aria-hidden="true">{MARKS[tone]}</span>
      <div className="ui-alert__body">
        {title && <p className="ui-alert__title">{title}</p>}
        {children}
      </div>
      {onDismiss && (
        <IconButton label={dismissLabel ?? t('common.dismiss')} size="s" className="ui-alert__dismiss" onClick={onDismiss}>
          <CloseIcon />
        </IconButton>
      )}
    </div>
  );
}
