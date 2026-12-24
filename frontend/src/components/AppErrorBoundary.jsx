import React from 'react';

/**
 * Catches render errors so a crash shows a recovery screen instead of a blank page.
 * The error is logged to the console for diagnosis.
 */
export class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('[Bizora] Render error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="pine-shell" style={{ display: 'grid', placeItems: 'center', padding: 24, minHeight: '100vh' }}>
        <div className="pine-formbox" role="alert">
          <h1>Something went wrong</h1>
          <p className="pine-sub">The page could not be displayed. Reload to try again. If it keeps happening, tell your administrator.</p>
          <button type="button" className="pine-btn" onClick={() => window.location.reload()}>
            Reload
          </button>
          <details style={{ marginTop: 12, fontSize: 12, color: '#64748b' }}>
            <summary>Technical details</summary>
            <pre style={{ whiteSpace: 'pre-wrap' }}>{String(this.state.error?.message || this.state.error)}</pre>
          </details>
        </div>
      </div>
    );
  }
}
