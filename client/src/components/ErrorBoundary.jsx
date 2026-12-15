import { Component } from 'react';
import i18n from '../i18n/i18n.js';
import ErrorState from '../ui/ErrorState.jsx';

// Around the whole site, above its providers, so it also catches an error that comes from the settings or the session.
// It stands in for everything, so it uses no provider: i18n.t works without one.
export default class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="container section">
        <ErrorState titleAs="h1" title={i18n.t('crash.title')} onRetry={() => window.location.reload()}>
          {i18n.t('crash.text')}
        </ErrorState>
        {/* A page that breaks every time needs another way out. A plain link, because the router is gone too. */}
        <p className="font-mono" style={{ marginTop: 20, textAlign: 'center' }}><a href="/">{i18n.t('common.backHome')}</a></p>
      </main>
    );
  }
}
