import { TICKER } from '../config.js';
import Marquee from './Marquee.jsx';
import './Ticker.css';

// The tilted white strip that overlaps the bottom of the hero.
export default function Ticker() {
  const lines = [...TICKER, ...TICKER];
  return (
    <div className="ticker ink-block font-display" aria-hidden="true">
      <Marquee seconds={24}>
        {lines.flatMap((line, i) => [
          <span key={`t${i}`} className="ticker__item">{line}</span>,
          <span key={`d${i}`} className="ticker__dot">●</span>,
        ])}
      </Marquee>
    </div>
  );
}
