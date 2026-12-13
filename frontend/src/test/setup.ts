// Fixed timezone so formatted dates and times are identical on every machine and in CI.
process.env.TZ = 'UTC';

import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Unmount rendered components between tests so DOM state never leaks.
afterEach(() => cleanup());
