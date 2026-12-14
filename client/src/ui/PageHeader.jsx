import './PageHeader.css';

// The title is the page's only <h1>. Wrap a word or number of the eyebrow in <b> to colour it: <><b>12</b> TEAMS</>.
export default function PageHeader({ eyebrow, title, description, actions, className = '', ...props }) {
  return (
    <header {...props} className={`ui-page-header ${className}`}>
      <div className="ui-page-header__text">
        {eyebrow && <p className="ui-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="ui-page-header__title">{title}</h1>
        {description && <p className="ui-page-header__description">{description}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}
