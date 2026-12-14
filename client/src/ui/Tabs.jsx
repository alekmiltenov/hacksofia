import { useId, useRef } from 'react';
import './Tabs.css';

// Only the open tab's content is mounted, and it's keyed by the tab, so switching tabs starts the new panel
// fresh: a draft typed in one tab never shows up in another. Keep state above Tabs if it must survive a switch.
export default function Tabs({ label, tabs, value, onChange, className = '', ...props }) {
  const baseId = useId();
  const tabRefs = useRef({});
  const active = tabs.find((tab) => tab.id === value) ?? tabs[0];

  function onKeyDown(event) {
    const next = nextTabIndex(event.key, tabs.indexOf(active), tabs.length);
    if (next === undefined) return;
    event.preventDefault();
    onChange(tabs[next].id);
    tabRefs.current[tabs[next].id]?.focus();
  }

  return (
    <div className={`ui-tabs ${className}`} {...props}>
      <div className="ui-tabs__list" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
        {tabs.map((tab) => {
          const isActive = tab === active;
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              id={`${baseId}-${tab.id}`}
              type="button"
              role="tab"
              className="ui-tabs__tab"
              aria-selected={isActive}
              aria-controls={isActive ? `${baseId}-panel-${tab.id}` : undefined}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        key={active.id}
        id={`${baseId}-panel-${active.id}`}
        className="ui-tabs__panel"
        role="tabpanel"
        aria-labelledby={`${baseId}-${active.id}`}
        tabIndex={0}
      >
        {active.content}
      </div>
    </div>
  );
}

/** The tab a key moves to (wrapping at the ends), or undefined for other keys. */
function nextTabIndex(key, index, count) {
  return { ArrowRight: (index + 1) % count, ArrowLeft: (index - 1 + count) % count, Home: 0, End: count - 1 }[key];
}
