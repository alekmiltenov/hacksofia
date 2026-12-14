import { Link } from 'react-router-dom';

// Simple centred message for loading / not found states.
export default function PageMessage({ title, children }) {
  return (
    <section className="container section" style={{ minHeight: '50vh' }}>
      {title && <h1 className="section-title font-display">{title}</h1>}
      <p className="font-mono" style={{ color: 'var(--grey-text)' }}>{children}</p>
      {title && <Link to="/" className="button button--accent" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>BACK HOME</Link>}
    </section>
  );
}
