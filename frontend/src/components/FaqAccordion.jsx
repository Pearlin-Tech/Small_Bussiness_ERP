import React, { useState } from 'react';
import { FAQ_ITEMS } from '../data/homepageData';

/**
 * Clean 2-column interactive FAQ accordion inspired by reference video3 frame 6,
 * using CSS grid-template-rows for silky smooth height transitions and full ARIA state.
 */
export function FaqAccordion() {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  const leftItems = FAQ_ITEMS.filter((_, idx) => idx % 2 === 0);
  const rightItems = FAQ_ITEMS.filter((_, idx) => idx % 2 === 1);

  const renderItem = (item) => {
    const isOpen = openId === item.id;
    const panelId = `faq-panel-${item.id}`;
    return (
      <div
        key={item.id}
        className={`faq-item has-spotlight ${isOpen ? 'faq-item--open' : ''}`}
      >
        <button
          type="button"
          className="faq-trigger"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setOpenId(isOpen ? null : item.id)}
        >
          <span>{item.question}</span>
          <span className="faq-chevron" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>

        <div id={panelId} className="faq-panel" role="region" aria-hidden={!isOpen}>
          <div className="faq-panel__inner">
            <p>{item.answer}</p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="faq-columns">
      <div className="faq-col">{leftItems.map(renderItem)}</div>
      <div className="faq-col">{rightItems.map(renderItem)}</div>
    </div>
  );
}
