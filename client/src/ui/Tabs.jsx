import { useId, useRef } from 'react';
import './Tabs.css';

// Views of one page that replace each other (admin: Users / Teams / Mentors). Controlled:
// tabs: [{ id, label, content }], value: the open tab's id, onChange(id). label: what the tabs are, for screen readers.
// Keyboard: ← → move between tabs (and open them), Home and End jump to the first and last.
export default function Tabs({ label, tabs, value, onChange }) {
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
    <div className="ui-tabs">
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
              aria-controls={`${baseId}-panel`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(tab.id)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div id={`${baseId}-panel`} className="ui-tabs__panel" role="tabpanel" aria-labelledby={`${baseId}-${active.id}`} tabIndex={0}>
        {active.content}
      </div>
    </div>
  );
}

/** The tab a key moves to (wrapping at the ends), or undefined for other keys. */
function nextTabIndex(key, index, count) {
  return { ArrowRight: (index + 1) % count, ArrowLeft: (index - 1 + count) % count, Home: 0, End: count - 1 }[key];
}
