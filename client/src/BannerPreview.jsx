import './styles/global.css';
import React from 'react';
import { createRoot } from 'react-dom/client';
import HalftoneHero from './components/HalftoneHero/HalftoneHero.jsx';
import { DOT_GRID as NDK } from './components/HalftoneHero/dotGrid.js';
import { DOT_GRID as NEVSKY } from './components/HalftoneHero/dotGrid.nevsky.js';
import { DOT_GRID as SOFIA } from './components/HalftoneHero/dotGrid.sofia.js';
import { DOT_GRID as KOPITOTO } from './components/HalftoneHero/dotGrid.kopitoto.js';
import ThemePicker from './components/ThemePicker.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';

// Banner-only page for comparing hero pictures (e.g. for future editions). Open /banners.html in `npm run dev`,
// or `npm run build:banners` for one self-contained file. Not part of the website itself.

const BANNERS = [
  { title: 'ALEXANDER NEVSKY', grid: NEVSKY, credit: 'Photo: vyty77, CC BY 3.0, via Wikimedia Commons' },
  { title: 'SVETA SOFIA', grid: SOFIA, credit: 'Photo: Dennis Jarvis, CC BY 2.0, via Wikimedia Commons' },
  { title: 'KOPITOTO TV TOWER, VITOSHA', grid: KOPITOTO, credit: 'Photo: Nikolai Karaneschev, CC BY 3.0, via Wikimedia Commons' },
  { title: 'NDK (CURRENT)', grid: NDK, credit: 'Photo: Deensel, CC BY 2.0, via Wikimedia Commons' },
];

function BannerPreview() {
  return (
    <main>
      {BANNERS.map(({ title, grid, credit }) => (
        <section key={title} aria-label={title}>
          <div className="container font-mono" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, padding: '18px 0 12px', fontSize: 12, letterSpacing: '0.12em' }}>
            <b style={{ color: 'var(--accent)' }}>{title}</b>
            <span style={{ color: '#8A8A8A' }}>{credit}</span>
          </div>
          <HalftoneHero grid={grid} />
        </section>
      ))}
      <ThemePicker />
    </main>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <BannerPreview />
    </ThemeProvider>
  </React.StrictMode>,
);
