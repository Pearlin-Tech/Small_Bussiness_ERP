import React, { useEffect, useRef, useState } from 'react';
import { Header } from '../components/Header';
import { SplitButton } from '../components/SplitButton';
import { DashboardPreview } from '../components/DashboardPreview';
import { ModuleExplorer } from '../components/ModuleExplorer';
import { RoleCarousel } from '../components/RoleCarousel';
import { MasonryCapabilities } from '../components/MasonryCapabilities';
import { ParticleScene } from '../components/ParticleScene';
import { ThinkingDotsBackground } from '../components/ThinkingDotsBackground';
import { ParallaxMedia } from '../components/ParallaxMedia';
import { FaqAccordion } from '../components/FaqAccordion';
import { CountUpNumber } from '../components/CountUpNumber';
import { useCardSpotlights } from '../components/Spotlight';
import {
  ScrollScrubHeading,
  ScrollTextReveal,
  SplitRevealText,
} from '../components/ScrollText';
import { usePrefersReducedMotion, useReveal } from '../components/UseReveal';
import teamPlaybookImg from '../assets/team-playbook.jpg';
import {
  BrandMark,
  IconArrowUpRight,
  IconFileSpreadsheet,
  IconLock,
  IconMinusCircle,
  IconPackage,
  IconReceipt,
  IconShieldCheck,
  IconSparkDiamond,
} from '../components/Icons';
import {
  DIFFERENCE_POINTS,
  EDITORIAL_ROWS,
  OUT_OF_SCOPE_ITEMS,
  PROPOSED_DEFAULTS,
  REPORT_ITEMS,
  STANDARDS_ITEMS,
  STAT_TILES,
  VALUE_PILLARS,
  WORKFLOW_STEPS,
} from '../data/homepageData';

const PILLAR_ICONS = {
  package: IconPackage,
  receipt: IconReceipt,
  shield: IconShieldCheck,
};

const EDITORIAL_ICONS = [IconPackage, IconSparkDiamond, IconReceipt, IconLock];

function RevealBand({ children, className = '', id, as: Tag = 'section' }) {
  const { ref, visible } = useReveal({ threshold: 0.08 });
  return (
    <Tag
      id={id}
      ref={ref}
      className={`${className} reveal-block ${visible ? 'is-visible' : ''}`.trim()}
    >
      {children}
    </Tag>
  );
}

export function HomePage({ onNavigate }) {
  useCardSpotlights();
  const reducedMotion = usePrefersReducedMotion();
  const [scrolled, setScrolled] = useState(false);
  const [showFloatingCta, setShowFloatingCta] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const heroCopyRef = useRef(null);
  const heroDeviceRef = useRef(null);
  const commandDeviceRef = useRef(null);

  useEffect(() => {
    let rafId = 0;

    const updateScroll = () => {
      rafId = 0;
      const y = window.scrollY;
      const vh = window.innerHeight || 900;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      const progress = Math.min(1, Math.max(0, y / maxScroll));

      setScrolled(y > 56);
      const nearBottom = maxScroll - y < 320;
      setShowFloatingCta(y > 520 && !nearBottom);
      setScrollProgress(progress);

      if (!reducedMotion) {
        const heroRatio = Math.min(1, Math.max(0, y / 560));

        // Smooth scroll-exit lift & fade on hero text
        if (heroCopyRef.current) {
          const copyY = heroRatio * -36;
          const copyOpacity = Math.max(0.28, 1 - heroRatio * 0.72);
          heroCopyRef.current.style.transform = `translate3d(0, ${copyY.toFixed(1)}px, 0)`;
          heroCopyRef.current.style.opacity = copyOpacity.toFixed(3);
        }

        // Hero peeking dashboard lifts & straightens on scroll
        if (heroDeviceRef.current) {
          const translateY = (1 - heroRatio) * 24 - heroRatio * 18;
          const scale = 0.94 + heroRatio * 0.06;
          heroDeviceRef.current.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
        }

        // Command center laptop subtly glides into frame with perspective settle
        if (commandDeviceRef.current) {
          const rect = commandDeviceRef.current.getBoundingClientRect();
          const norm = Math.min(1, Math.max(-1, (vh * 0.55 - (rect.top + rect.height * 0.5)) / vh));
          const tilt = Math.max(-4, Math.min(4, -norm * 5));
          const lift = norm * -16;
          commandDeviceRef.current.style.transform = `perspective(1400px) rotateX(${tilt.toFixed(2)}deg) translate3d(0, ${lift.toFixed(1)}px, 0)`;
        }
      } else {
        if (heroCopyRef.current) {
          heroCopyRef.current.style.transform = '';
          heroCopyRef.current.style.opacity = '';
        }
        if (heroDeviceRef.current) heroDeviceRef.current.style.transform = '';
        if (commandDeviceRef.current) commandDeviceRef.current.style.transform = '';
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  const handleRouteClick = (event, path) => {
    if (onNavigate && path.startsWith('/')) {
      event.preventDefault();
      onNavigate(path);
    }
  };

  return (
    <div className="page-root dark-surface">
      {/* Unified site-wide Thinking Dots canvas flowing behind the ENTIRE site */}
      <ThinkingDotsBackground />

      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Header
        onNavigate={onNavigate}
        scrolled={scrolled}
        scrollProgress={scrollProgress}
      />

      <main id="main-content" className="page-main">
        {/* Band 1: Clean Open Hero floating directly over Thinking Dots */}
        <section className="hero-open" aria-labelledby="hero-title">
          <div className="container">
            <div ref={heroCopyRef} className="hero-content">
              <div className="hero-brand-chip animate-rise" aria-hidden="true">
                <BrandMark />
              </div>

              <h1 id="hero-title" className="hero-title">
                <SplitRevealText lines={['One workspace.', 'Clear control.']} />
              </h1>

              <p className="hero-copy animate-rise-delay">
                Bring customers, inventory, purchases, invoicing, payments, expenses,
                and reports into one calm browser workspace built for small businesses.
              </p>

              <div className="hero-actions animate-rise-delay">
                <SplitButton
                  label="Sign in"
                  href="/login"
                  onNavigate={onNavigate}
                  variant="primary"
                />
                <a href="#command-center" className="hero-secondary-link">
                  Preview workspace
                </a>
              </div>
            </div>

            <div ref={heroDeviceRef} className="hero-device">
              <DashboardPreview variant="hero" />
            </div>
          </div>
        </section>

        {/* Band 2: Operational Defaults Strip */}
        <section className="section-band" id="standards" aria-labelledby="standards-title">
          <div className="container">
            <div className="standards-band">
              <ScrollScrubHeading
                id="standards-title"
                as="h2"
                className="standards-title scrub-center"
                text="Built around clear business defaults"
              />
              <ScrollTextReveal className="standards-note">
                Proposed defaults from the technical scope and milestone plan — confirm tax and rounding rules before live posting.
              </ScrollTextReveal>

              <RevealBand className="standards-grid" as="ul">
                {STANDARDS_ITEMS.map((item, idx) => (
                  <li
                    key={item.label}
                    className="standard-item has-spotlight stagger-child"
                    style={{ transitionDelay: `${idx * 55}ms` }}
                  >
                    <strong>{item.label}</strong>
                    <span>{item.detail}</span>
                  </li>
                ))}
              </RevealBand>
            </div>
          </div>
        </section>

        {/* Band 3 & 4 + 5: Crisp Architectural White Band for Statement, Pillars & Workflow */}
        <section className="editorial-white-band" id="workflow" aria-labelledby="statement-title">
          <div className="container">
            <div className="statement-grid">
              <div className="statement-left">
                <span className="bracket-pill bracket-pill--light">[ Bizora · Business ERP ]</span>
                <ScrollScrubHeading
                  id="statement-title"
                  as="h2"
                  className="statement-heading scrub-dark"
                  text="Structured operations for growing small teams"
                />
              </div>

              <div className="statement-right">
                <ScrollTextReveal>
                  Replace scattered spreadsheets with one consistent browser application.
                  Purchases feed inventory, issued sales adjust stock and balances, and
                  every payment or correction stays traceable inside a role-aware ledger.
                </ScrollTextReveal>
                <SplitButton
                  label="Sign in"
                  href="/login"
                  onNavigate={onNavigate}
                  variant="dark"
                />
              </div>
            </div>

            <RevealBand className="pillars-grid" as="div">
              {VALUE_PILLARS.map((pillar, idx) => {
                const Icon = PILLAR_ICONS[pillar.icon] || IconPackage;
                return (
                  <article
                    key={pillar.id}
                    className="pillar-card pillar-card--light has-spotlight stagger-child"
                    style={{ transitionDelay: `${idx * 90}ms` }}
                  >
                    <span className="pillar-icon pillar-icon--light" aria-hidden="true">
                      <Icon width={20} height={20} />
                    </span>
                    <h3 className="pillar-title">{pillar.title}</h3>
                    <div className="pillar-rule" aria-hidden="true" />
                    <p className="pillar-body">{pillar.body}</p>
                  </article>
                );
              })}
            </RevealBand>

            <div className="workflow-divider" />

            <div className="sheet-header">
              <span className="sheet-eyebrow">Connected flow</span>
              <ScrollScrubHeading
                id="workflow-title"
                as="h2"
                className="sheet-heading scrub-center scrub-dark"
                text="One purchase-to-payment cycle without guesswork"
              />
              <ScrollTextReveal className="sheet-copy">
                Every stage enforces consistent inventory and balance rules so drafts never distort stock and posted records keep their history.
              </ScrollTextReveal>
            </div>

            <RevealBand className="workflow-strip" as="ol">
              {WORKFLOW_STEPS.map((item, idx) => (
                <li
                  key={item.step}
                  className="workflow-step has-spotlight stagger-child"
                  style={{ transitionDelay: `${idx * 65}ms` }}
                >
                  <span className="workflow-step__num tabular">{item.step}</span>
                  <h3 className="workflow-step__title">{item.title}</h3>
                  <p className="workflow-step__summary">{item.summary}</p>
                  <p className="workflow-step__rule">{item.rule}</p>
                </li>
              ))}
            </RevealBand>
          </div>
        </section>

        {/* Band 6: Command Center Showcase with Scroll Perspective Settle */}
        <section className="section-band" id="command-center" aria-labelledby="command-title">
          <div className="container">
            <div className="section-center-head">
              <span className="bracket-pill">[ Future Management Workspace ]</span>
              <ScrollScrubHeading
                id="command-title"
                as="h2"
                className="display-heading"
                text="Welcome to your command center"
              />
              <ScrollTextReveal className="display-copy">
                Step through the interactive tour or switch sidebar tabs to preview the light VANTUS-inspired workspace planned for Stage 3.
              </ScrollTextReveal>
            </div>

            <div ref={commandDeviceRef} className="command-device">
              <DashboardPreview variant="full" />
            </div>
          </div>
        </section>

        {/* Band 7: Interactive 10-Module Explorer */}
        <section className="section-band" id="modules" aria-labelledby="modules-title">
          <div className="container">
            <div className="section-center-head">
              <span className="bracket-pill">[ Intuitive Experience · All 10 Modules ]</span>
              <ScrollScrubHeading
                id="modules-title"
                as="h2"
                className="display-heading"
                text="Modules designed for how you work"
              />
              <ScrollTextReveal className="display-copy">
                Every functional area from the Small Business ERP Technical Scope, organized with clear stock, billing, and audit rules.
              </ScrollTextReveal>
            </div>

            <ModuleExplorer onNavigate={onNavigate} />
          </div>
        </section>

        {/* Band 8: Role Showcase Carousel with Scroll-Parallax Photos */}
        <section className="section-band" id="roles" aria-labelledby="roles-title">
          <div className="container">
            <div className="section-center-head">
              <span className="bracket-pill">[ Who It&apos;s For ]</span>
              <ScrollScrubHeading
                id="roles-title"
                as="h2"
                className="display-heading"
                text="Built for every role running the business"
              />
              <ScrollTextReveal className="display-copy">
                Administrators configure business rules and user access inside Settings. Staff see only the operational modules assigned to them.
              </ScrollTextReveal>
              <div className="center-cta">
                <SplitButton
                  label="Sign in"
                  href="/login"
                  onNavigate={onNavigate}
                  variant="primary"
                />
              </div>
            </div>

            <RoleCarousel />
          </div>
        </section>

        {/* Band 9: Staggered Masonry Capabilities */}
        <section className="section-band" aria-labelledby="masonry-title">
          <div className="container">
            <div className="section-center-head">
              <span className="bracket-pill">[ Built for Everyday Accuracy ]</span>
              <ScrollScrubHeading
                id="masonry-title"
                as="h2"
                className="display-heading"
                text="Every operational detail, connected"
              />
              <ScrollTextReveal className="display-copy">
                Core capabilities drawn directly from the Technical Scope—no invented features, fake testimonials, or placeholder logos.
              </ScrollTextReveal>
            </div>

            <MasonryCapabilities />
          </div>
        </section>

        {/* Band 10: Glue Dots Sculpture + Scroll-Scrub Difference Band */}
        <section className="section-band difference-band" id="difference" aria-labelledby="difference-title">
          <div className="container">
            <div className="difference-stage">
              <ParticleScene height={640} />
              <p className="difference-hint" aria-hidden="true">
                Keep scrolling: the Bizora mark gathers, turns, then breaks apart
              </p>
              <ScrollScrubHeading
                id="difference-title"
                as="h2"
                className="difference-heading"
                text="How it’s built differently"
              />
            </div>

            <RevealBand className="difference-grid" as="div">
              {DIFFERENCE_POINTS.map((point, idx) => (
                <article
                  key={point.title}
                  className="difference-card has-spotlight stagger-child"
                  style={{ transitionDelay: `${idx * 80}ms` }}
                >
                  <h3>{point.title}</h3>
                  <p>{point.body}</p>
                </article>
              ))}
            </RevealBand>
          </div>
        </section>

        {/* Band 11: Editorial Rows + Scroll-Parallax Playbook Photo + Stat Tiles */}
        <section className="section-band" aria-labelledby="playbook-title">
          <div className="container">
            <div className="editorial-intro">
              <BrandMark className="brand-mark--sm" />
              <ScrollScrubHeading
                as="h2"
                className="editorial-statement scrub-center"
                text="Not another bloated enterprise suite. Practical workflows for everyday small businesses."
              />
            </div>

            <RevealBand className="editorial-list" as="ul">
              {EDITORIAL_ROWS.map((row, idx) => {
                const Icon = EDITORIAL_ICONS[idx % EDITORIAL_ICONS.length];
                return (
                  <li
                    key={row.id}
                    className="editorial-row has-spotlight stagger-child"
                    style={{ transitionDelay: `${idx * 65}ms` }}
                  >
                    <div className="editorial-row__lead">
                      <span className="editorial-row__icon" aria-hidden="true">
                        <Icon width={19} height={19} />
                      </span>
                      <h3>{row.title}</h3>
                    </div>
                    <p>{row.body}</p>
                  </li>
                );
              })}
            </RevealBand>

            <RevealBand className="playbook-card has-spotlight" as="div">
              <ParallaxMedia
                src={teamPlaybookImg}
                alt="Small business colleagues reviewing operations together around a sunlit oak desk with notebooks and laptop"
                className="playbook-card__media"
                strength={26}
              />
              <div className="playbook-card__copy">
                <ScrollScrubHeading
                  id="playbook-title"
                  as="h2"
                  className="playbook-heading"
                  text="Your operational playbook"
                />
                <ScrollTextReveal>
                  Standardize everyday purchasing, stock adjustments, invoicing, and payment allocation in one workspace. Everyone works from the same rules, leaving a clear history behind every transaction.
                </ScrollTextReveal>
                <ScrollTextReveal delayMs={80}>
                  As operations grow, Administrator settings keep numbering rules, taxes, units, categories, and Staff access organized without silent edits or lost records.
                </ScrollTextReveal>
                <SplitButton
                  label="Go to sign-in preview"
                  href="/login"
                  onNavigate={onNavigate}
                  variant="primary"
                />
              </div>
            </RevealBand>

            <RevealBand className="stat-tiles" as="div">
              {STAT_TILES.map((stat, idx) => (
                <article
                  key={stat.id}
                  className={`stat-tile stat-tile--${stat.tone} has-spotlight stagger-child`}
                  style={{ transitionDelay: `${idx * 75}ms` }}
                >
                  <span className="stat-tile__label">{stat.label}</span>
                  <strong className="stat-tile__value">
                    <CountUpNumber target={stat.target} suffix={stat.suffix} />
                  </strong>
                  <span className="stat-tile__sub">{stat.sub}</span>
                </article>
              ))}
            </RevealBand>
          </div>
        </section>

        {/* Band 12 + 13: Crisp White Band for Reports, Boundaries & Interactive FAQ */}
        <section className="editorial-white-band" id="reports" aria-labelledby="reports-title">
          <div className="container">
            <div className="sheet-header">
              <span className="sheet-eyebrow">Reports &amp; scope boundaries</span>
              <ScrollScrubHeading
                id="reports-title"
                as="h2"
                className="sheet-heading scrub-center scrub-dark"
                text="Six CSV-ready reports and transparent MVP boundaries"
              />
              <ScrollTextReveal className="sheet-copy">
                Built to keep daily reporting concise while clearly stating proposed defaults and excluded features.
              </ScrollTextReveal>
            </div>

            <div className="reports-layout">
              <RevealBand className="reports-grid" as="ul">
                {REPORT_ITEMS.map((report, idx) => (
                  <li
                    key={report.name}
                    className="report-card has-spotlight stagger-child"
                    style={{ transitionDelay: `${idx * 55}ms` }}
                  >
                    <div className="report-card__head">
                      <span className="report-card__icon" aria-hidden="true">
                        <IconFileSpreadsheet width={18} height={18} />
                      </span>
                      <span className="report-card__meta">{report.meta}</span>
                    </div>
                    <h3 className="report-card__title">{report.name}</h3>
                    <p className="report-card__detail">{report.detail}</p>
                  </li>
                ))}
              </RevealBand>

              <RevealBand className="boundaries-panel has-spotlight" as="aside">
                <div className="boundaries-group">
                  <h3>Proposed defaults</h3>
                  <dl className="defaults-list">
                    {PROPOSED_DEFAULTS.map((item) => (
                      <div key={item.label} className="defaults-row">
                        <dt>{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="boundaries-group boundaries-group--excluded">
                  <h3>Excluded from MVP scope</h3>
                  <ul className="excluded-list">
                    {OUT_OF_SCOPE_ITEMS.map((item) => (
                      <li key={item}>
                        <IconMinusCircle width={15} height={15} />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </RevealBand>
            </div>

            <div className="workflow-divider" id="faq" />

            <div className="section-center-head">
              <span className="bracket-pill bracket-pill--light">[ Project FAQ ]</span>
              <ScrollScrubHeading
                id="faq-title"
                as="h2"
                className="sheet-heading scrub-center scrub-dark"
                text="Frequently asked questions"
              />
            </div>

            <RevealBand className="faq-wrap faq-wrap--light" as="div">
              <FaqAccordion />
            </RevealBand>
          </div>
        </section>
      </main>

      {/* Rich Multi-Column Architectural Footer */}
      <footer className="rich-footer">
        <div className="container">
          <div className="rich-footer__top">
            <div className="rich-footer__left">
              <a href="/" className="brand" onClick={(event) => handleRouteClick(event, '/')}>
                <BrandMark />
                <span className="brand__text">
                  <strong>Bizora</strong>
                </span>
              </a>
              <p className="rich-footer__note">
                Calm, multi-business ERP for everyday sales, inventory, purchasing, billing, payments, and expenses. Sample figures shown across previews are illustrative.
              </p>

              <div className="rich-footer__cols">
                <div>
                  <h4>Explore</h4>
                  <ul>
                    <li><a href="#workflow">Workflow</a></li>
                    <li><a href="#command-center">Command Center</a></li>
                    <li><a href="#modules">All 10 Modules</a></li>
                    <li><a href="#difference">Architecture</a></li>
                  </ul>
                </div>
                <div>
                  <h4>Access</h4>
                  <ul>
                    <li><a href="#roles">Administrator</a></li>
                    <li><a href="#roles">Staff Operations</a></li>
                    <li><a href="/login" onClick={(event) => handleRouteClick(event, '/login')}>Sign in</a></li>
                    <li><a href="/register" onClick={(event) => handleRouteClick(event, '/register')}>Register business</a></li>
                    <li><a href="#faq">FAQ</a></li>
                    <li><a href="/articles/">Guides</a></li>
                  </ul>
                </div>
                <div>
                  <h4>Reports</h4>
                  <ul>
                    <li><a href="#reports">Sales &amp; Purchases</a></li>
                    <li><a href="#reports">Inventory Alerts</a></li>
                    <li><a href="#reports">Receivables &amp; Payables</a></li>
                    <li><a href="#reports">Expense Summary</a></li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="rich-footer__cta-card has-spotlight">
              <h3>Ready to run your business?</h3>
              <p>
                Sign in to your workspace or register a new business in minutes with secure cloud sign-in and private workspace storage.
              </p>
              <SplitButton
                label="Open Bizora"
                href="/login"
                onNavigate={onNavigate}
                variant="primary"
              />
            </div>
          </div>

          <div className="rich-footer__bottom">
            <span>Bizora · Business Operations</span>
            <span>Defaults: INR · Asia/Kolkata · 15-day terms · Threshold 5</span>
          </div>
        </div>
      </footer>

      <a
        href="/login"
        onClick={(event) => handleRouteClick(event, '/login')}
        className={`floating-cta ${showFloatingCta ? 'floating-cta--visible' : ''}`}
        tabIndex={showFloatingCta ? 0 : -1}
        aria-hidden={!showFloatingCta}
      >
        <span>Sign in</span>
        <IconArrowUpRight width={14} height={14} />
      </a>
    </div>
  );
}
