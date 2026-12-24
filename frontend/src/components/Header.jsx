import React, { useEffect, useRef, useState } from 'react';
import { BrandMark, IconArrowUpRight, IconMenu, IconX } from './Icons';
import { InstallPwaButton } from './PwaControls';
import { NAV_LINKS } from '../data/homepageData';

const STATIC_PAGE = /^\/(articles|small-business-erp-software|gst-invoicing-software|inventory-management-software|payment-tracking-software|how-to-[a-z-]+|why-your-stock-[a-z-]+)\/?$/;

export function Header({ onNavigate, scrolled = false, scrollProgress = 0 }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const toggleBtnRef = useRef(null);
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!drawerOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        toggleBtnRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [drawerOpen]);

  const handleRouteClick = (event, path) => {
    // Static pages (guides, product pages) are separate files, so they load normally instead of through the app.
    if (onNavigate && path.startsWith('/') && !STATIC_PAGE.test(path)) {
      event.preventDefault();
      setDrawerOpen(false);
      onNavigate(path);
    }
  };

  const handleAnchorClick = () => {
    setDrawerOpen(false);
  };

  return (
    <>
      <div
        className="scroll-progress"
        aria-hidden="true"
        style={{ transform: `scaleX(${scrollProgress.toFixed(4)})` }}
      />

      <header className={`site-header ${scrolled ? 'site-header--scrolled' : ''}`}>
        <div className="site-header__inner">
          <a
            href="/"
            className="brand"
            onClick={(event) => handleRouteClick(event, '/')}
            aria-label="Bizora home"
          >
            <BrandMark />
            <span className="brand__text">
              <strong>Bizora</strong>
            </span>
          </a>

          <nav className="desktop-nav" aria-label="Main navigation">
            <ul className="desktop-nav__list">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="desktop-nav__link"
                    onClick={item.href.startsWith('/') ? (e) => handleRouteClick(e, item.href) : undefined}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="site-header__actions">
            <a
              href="/login"
              onClick={(event) => handleRouteClick(event, '/login')}
              className="nav-signin"
            >
              Sign in
              <IconArrowUpRight width={15} height={15} />
            </a>

            <button
              ref={toggleBtnRef}
              type="button"
              className="menu-toggle"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setDrawerOpen(true)}
            >
              <IconMenu width={20} height={20} />
            </button>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div
          className="drawer-backdrop"
          role="presentation"
          onClick={() => {
            setDrawerOpen(false);
            toggleBtnRef.current?.focus();
          }}
        >
          <div
            id="mobile-nav-drawer"
            className="mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-drawer__head">
              <span className="brand">
                <BrandMark />
                <span className="brand__text">
                  <strong>Bizora</strong>
                </span>
              </span>
              <button
                ref={closeBtnRef}
                type="button"
                className="drawer-close"
                aria-label="Close navigation menu"
                onClick={() => {
                  setDrawerOpen(false);
                  toggleBtnRef.current?.focus();
                }}
              >
                <IconX width={20} height={20} />
              </button>
            </div>

            <nav aria-label="Mobile links">
              <ul className="mobile-drawer__list">
                {NAV_LINKS.map((item) => (
                  <li key={item.href}>
                    <a
                      href={item.href}
                      className="mobile-drawer__link"
                      onClick={item.href.startsWith('/') ? (e) => handleRouteClick(e, item.href) : handleAnchorClick}
                    >
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <a
              href="/login"
              onClick={(event) => handleRouteClick(event, '/login')}
              className="mobile-drawer__cta"
            >
              <span>Sign in to workspace</span>
              <IconArrowUpRight width={16} height={16} />
            </a>
            <InstallPwaButton dark className="mobile-drawer__install" />
          </div>
        </div>
      )}
    </>
  );
}
