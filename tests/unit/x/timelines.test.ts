import { describe, expect, it, vi } from 'vitest';

import { fetchUserTimeline, lookupUsersByUsername } from '../../../src/x/timelines.js';

describe('x timelines', () => {
  it('looks up users by username', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await lookupUsersByUsername(['handsdiff', 'bicep_pump'], {
      bearerToken: 'token',
      fetchImpl: fetchMock,
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));

    expect(requestUrl.origin + requestUrl.pathname).toBe('https://api.x.com/2/users/by');
    expect(requestUrl.searchParams.get('usernames')).toBe('handsdiff,bicep_pump');
  });

  it('fetches user timeline with the expected filters and cursor', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ data: [], includes: { media: [] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await fetchUserTimeline('101', {
      bearerToken: 'token',
      sinceId: '1912345678901234567',
      fetchImpl: fetchMock,
    });

    const requestUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));

    expect(requestUrl.origin + requestUrl.pathname).toBe('https://api.x.com/2/users/101/tweets');
    expect(requestUrl.searchParams.get('exclude')).toBe('replies,retweets');
    expect(requestUrl.searchParams.get('since_id')).toBe('1912345678901234567');
    expect(requestUrl.searchParams.get('max_results')).toBe('100');
  });
});
