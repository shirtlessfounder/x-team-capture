import { describe, expect, it, vi } from 'vitest';

import {
  fetchUserTimeline,
  lookupUsersByUsername,
  normalizeTimelineTweet,
} from '../../../src/x/timelines.js';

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

  it('normalizes quote tweets and media metadata', () => {
    const normalized = normalizeTimelineTweet(
      {
        id: '1911111111111111111',
        text: 'short text',
        note_tweet: {
          text: 'longer note tweet text',
        },
        created_at: '2026-04-14T15:00:00.000Z',
        conversation_id: '1911111111111111111',
        referenced_tweets: [
          {
            id: '1888888888888888888',
            type: 'quoted',
          },
        ],
        attachments: {
          media_keys: ['3_1'],
        },
      },
      new Map([
        [
          '3_1',
          {
            media_key: '3_1',
            type: 'photo',
            url: 'https://pbs.twimg.com/media/example.jpg',
          },
        ],
      ]),
      {
        id: '101',
        username: 'handsdiff',
        name: 'Hands Diff',
      },
    );

    expect(normalized.xPostId).toBe('1911111111111111111');
    expect(normalized.text).toBe('longer note tweet text');
    expect(normalized.isQuote).toBe(true);
    expect(normalized.quotedPostId).toBe('1888888888888888888');
    expect(normalized.media).toEqual([
      {
        mediaKey: '3_1',
        previewImageUrl: null,
        type: 'photo',
        url: 'https://pbs.twimg.com/media/example.jpg',
      },
    ]);
  });
});
