import './PageHeader.css';

// The title is the page's only <h1>; titleAs="h2" heads a section of a longer page. Wrap a word or number of the eyebrow in <b> to colour it: <><b>12</b> TEAMS</>.
export default function PageHeader({ eyebrow, title, titleAs: Title = 'h1', description, actions, className = '', ...props }) {
  const classes = ['ui-page-header', Title !== 'h1' && 'ui-page-header--section', className].filter(Boolean).join(' ');
  return (
    <header {...props} className={classes}>
      <div className="ui-page-header__text">
        {eyebrow && <p className="ui-page-header__eyebrow">{eyebrow}</p>}
        <Title className="ui-page-header__title">{title}</Title>
        {description && <p className="ui-page-header__description">{description}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}
