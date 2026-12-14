import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// findBy and waitFor give up after 1 s by default, too soon on a busy machine. Kept under the test timeout, so a real
// failure still says what was not found.
configure({ asyncUtilTimeout: 5000 });

// Unmount what each test rendered, so the next one starts with an empty page.
afterEach(cleanup);
