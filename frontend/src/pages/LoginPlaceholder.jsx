import React from 'react';
import { BrandMark, IconArrowLeft, IconLock } from '../components/Icons';

export function LoginPlaceholder({ onNavigate }) {
  const handleBack = (event) => {
    if (onNavigate) {
      event.preventDefault();
      onNavigate('/');
    }
  };

  return (
    <div className="login-stage dark-surface">
      <main className="login-card">
        <a href="/" className="brand" onClick={handleBack} aria-label="Small Business ERP home">
          <BrandMark />
          <span className="brand__text">
            Small Business <strong>ERP</strong>
          </span>
        </a>

        <div className="login-card__icon" aria-hidden="true">
          <IconLock width={22} height={22} />
        </div>

        <span className="bracket-pill">[ Stage 2 · Planned ]</span>
        <h1>Workspace sign-in</h1>
        <p>
          Authentication is intentionally queued as the next stage after public homepage approval.
          It will cover sign-in, sign-out, session expiry handling, and administrator-assisted password reset.
          Public self-registration is excluded from the MVP scope.
        </p>

        <ul className="login-plan-list">
          <li>Role-aware entry for Administrator and Staff accounts</li>
          <li>User and permission management lives inside Administrator Settings</li>
          <li>Demo credentials will be clearly marked until backend APIs connect</li>
        </ul>

        <a href="/" onClick={handleBack} className="login-back-btn">
          <IconArrowLeft width={16} height={16} />
          <span>Back to public homepage</span>
        </a>
      </main>
    </div>
  );
}
