import './PageHeader.css';

// The top of a page: a small mono eyebrow, the big title (the page's only <h1>), an optional line of text and
// actions on the right. Wrap a word or number of the eyebrow in <b> to colour it: <><b>12</b> TEAMS</>.
export default function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <header className="ui-page-header">
      <div className="ui-page-header__text">
        {eyebrow && <p className="ui-page-header__eyebrow">{eyebrow}</p>}
        <h1 className="ui-page-header__title">{title}</h1>
        {description && <p className="ui-page-header__description">{description}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}
