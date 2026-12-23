import React, { useState } from 'react';
import { useOnlineStatus, usePwaInstall, usePwaUpdate } from '../lib/pwa';

export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div className="pwa-offline-bar" role="status" aria-live="polite">
      <span className="pwa-offline-dot" aria-hidden="true" />
      <span>
        <strong>Offline mode.</strong> Viewing cached app shell. Financial postings and inventory updates require an internet connection — unsaved form drafts stay on this device.
      </span>
    </div>
  );
}

export function UpdateBanner() {
  const { available, applyUpdate } = usePwaUpdate();
  const [dismissed, setDismissed] = useState(false);

  if (!available || dismissed) return null;

  const hasOpenDialog =
    typeof document !== 'undefined' &&
    Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]'));

  return (
    <aside className="pwa-update-toast" role="status" aria-live="polite" aria-label="App update available">
      <div>
        <strong>Update available</strong>
        <p>
          {hasOpenDialog
            ? 'A new version of Bizora is ready. Finish your open form first, then refresh when ready.'
            : 'A newer version of Bizora is ready with the latest improvements.'}
        </p>
      </div>
      <div className="pwa-update-actions">
        <button type="button" className="pwa-btn" onClick={() => setDismissed(true)}>
          Later
        </button>
        <button
          type="button"
          className="pwa-btn pwa-btn--primary"
          onClick={applyUpdate}
          disabled={hasOpenDialog}
          title={hasOpenDialog ? 'Close your active form before refreshing' : 'Refresh to load the new version'}
        >
          Refresh when ready
        </button>
      </div>
    </aside>
  );
}

export function InstallPwaButton({ dark = false, className = '', label = 'Install app' }) {
  const { installed, canInstall, isIos, iosGuideOpen, setIosGuideOpen, triggerInstall } = usePwaInstall();

  if (installed || !canInstall) return null;

  return (
    <>
      <button
        type="button"
        className={`pwa-install-btn ${dark ? 'pwa-install-btn--dark' : ''} ${className}`.trim()}
        onClick={triggerInstall}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M5 21h14" />
        </svg>
        <span>{isIos ? 'Install on iPhone' : label}</span>
      </button>

      {iosGuideOpen && (
        <div
          className="pwa-ios-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Install Bizora on iPhone"
          onClick={() => setIosGuideOpen(false)}
        >
          <div className="pwa-ios-sheet" onClick={(e) => e.stopPropagation()}>
            <h3>Install Bizora on iPhone</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: '#a1a1aa' }}>
              Add Bizora to your Home Screen for full-screen standalone access:
            </p>
            <ol>
              <li>Tap the <strong>Share</strong> button in Safari&apos;s toolbar.</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> in the top-right corner.</li>
            </ol>
            <button type="button" className="pwa-btn pwa-btn--primary" style={{ width: '100%' }} onClick={() => setIosGuideOpen(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
