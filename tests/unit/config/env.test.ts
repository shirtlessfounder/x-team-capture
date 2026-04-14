import { describe, expect, it } from 'vitest';

import { loadEnv } from '../../../src/config/env.js';

describe('loadEnv', () => {
  it('parses required env vars and defaults the poll interval', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgres://localhost/db',
      X_BEARER_TOKEN: 'token',
    });

    expect(env.databaseUrl).toBe('postgres://localhost/db');
    expect(env.xBearerToken).toBe('token');
    expect(env.pollIntervalMinutes).toBe(10);
  });
});
