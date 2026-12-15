import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
// The kit reads its own words (CANCEL, TRY AGAIN, …) through i18n.
import '../src/i18n/i18n.js';

// findBy and waitFor give up after 1 s by default, too soon on a busy machine. Kept under the test timeout, so a real
// failure still says what was not found.
configure({ asyncUtilTimeout: 5000 });

// jsdom has no layout, so it has no observers either. These never report: tests that need a size or a position stub their own.
globalThis.IntersectionObserver = class { observe() {} disconnect() {} };
globalThis.ResizeObserver = class { observe() {} disconnect() {} };

// Unmount what each test rendered, so the next one starts with an empty page.
afterEach(cleanup);
