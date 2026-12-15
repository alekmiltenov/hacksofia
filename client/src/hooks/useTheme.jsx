import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { THEMES } from '../config.js';
import { tintFavicon } from '../utils/favicon.js';
import { isMono, isValidTheme, themeCssVars } from '../utils/theme.js';

// The visitor's colour theme, or the default. Remembered in localStorage and applied as CSS variables on <html>
// (see themeCssVars), so stylesheets just use var(--accent), var(--accent-fill), ...
// and only the hero banner and the picker need this hook directly.

// Not 'hacksofia-theme': there an older version also saved its yellow default for visitors who never picked a theme
const STORAGE_KEY = 'hacksofia-colour-theme';
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => readStored() ?? THEMES[0]);

  // Apply CSS variables before child layout/effects read computed colours (e.g. WhereMap).
  useLayoutEffect(() => {
    const html = document.documentElement;
    Object.entries(themeCssVars(theme)).forEach(([name, value]) => html.style.setProperty(name, value));
    if (isMono(theme)) html.dataset.mix = theme.mix;
    else delete html.dataset.mix;
  }, [theme]);

  useEffect(() => {
    tintFavicon(theme).catch(() => {
      /* icon fetch failed: the black-and-white default stays */
    });
    try {
      // The default isn’t saved, so visitors who never picked a theme get the new one when it changes
      if (theme === THEMES[0]) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
    } catch {
      /* storage blocked: fine, the theme just won't be remembered */
    }
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

function readStored() {
  try {
    const theme = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return isValidTheme(theme) ? theme : null;
  } catch {
    return null;
  }
}
