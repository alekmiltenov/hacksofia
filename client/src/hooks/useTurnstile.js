import { useCallback, useEffect, useRef } from 'react';

// Cloudflare Turnstile, the bot check the sign-in endpoints want a token from (server/API.md, Sessions).

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
// Cloudflare's always-pass test key. The server's .env.example has the matching test secret.
const TEST_SITE_KEY = '1x00000000000000000000AA';
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || (import.meta.env.DEV ? TEST_SITE_KEY : '');

let scriptLoad = null;

/**
 * Put `<div ref={containerRef} />` where the check may appear: it stays empty unless Cloudflare wants the visitor to
 * click. `getToken()` runs the check and resolves with a fresh one-use token; it rejects with
 * `{ code: 'turnstile_failed' | 'turnstile_unavailable' }`, the same codes the server uses.
 */
export function useTurnstile({ enabled, language }) {
  const containerRef = useRef(null);
  const widgetId = useRef(null);
  const pending = useRef(null); // { resolve, reject } while a check runs
  const showWidget = useRef(null); // loads the script if it isn't there yet, then draws the widget; set by the effect

  useEffect(() => {
    if (!enabled || !SITE_KEY) return undefined;
    let isCancelled = false;
    const settle = (action, value) => {
      pending.current?.[action](value);
      pending.current = null;
    };
    showWidget.current = () =>
      loadScript().then((turnstile) => {
        if (isCancelled || widgetId.current !== null) return;
        widgetId.current = turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          execution: 'execute',
          appearance: 'interaction-only',
          theme: 'dark', // the sign-up sheet is dark in every colour theme
          language,
          callback: (token) => settle('resolve', token),
          'error-callback': () => settle('reject', { code: 'turnstile_failed' }),
          'timeout-callback': () => settle('reject', { code: 'turnstile_failed' }),
        });
      });
    showWidget.current().catch(() => {}); // getToken() reports it when the visitor tries
    return () => {
      isCancelled = true;
      if (widgetId.current !== null) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
      settle('reject', { code: 'turnstile_unavailable' });
    };
  }, [enabled, language]);

  // Waits for a load that is still running and starts a new one after a failed load
  const getToken = useCallback(() => Promise.resolve(showWidget.current?.()).catch(() => {}).then(() => new Promise((resolve, reject) => {
    if (widgetId.current === null) {
      reject({ code: 'turnstile_unavailable' });
      return;
    }
    pending.current?.reject({ code: 'turnstile_failed' });
    pending.current = { resolve, reject };
    // A token works once, so every attempt starts a new check
    window.turnstile.reset(widgetId.current);
    window.turnstile.execute(widgetId.current);
  })), []);

  return { containerRef, getToken };
}

function loadScript() {
  scriptLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      scriptLoad = null; // try again next time
      script.remove();
      reject();
    };
    document.head.append(script);
  });
  return scriptLoad;
}
