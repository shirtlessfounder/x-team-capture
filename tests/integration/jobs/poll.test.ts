import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { TARGET_HANDLES } from '../../../src/config/targets.js';
import { createPool } from '../../../src/db/pool.js';
import { createCursorsRepository } from '../../../src/db/repositories/cursors-repository.js';
import { createPostsRepository } from '../../../src/db/repositories/posts-repository.js';
import { runPollJob } from '../../../src/jobs/poll.js';
import type { XApiResponse, XTweet, XUser } from '../../../src/x/types.js';

const databaseUrl =
  process.env.DATABASE_URL ??
  'postgres://postgres:postgres@localhost:54329/slack_link_capture';

async function waitForDatabase(pool: Pool): Promise<void> {
  let lastError: unknown;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await pool.query('select 1');
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolveAttempt) => setTimeout(resolveAttempt, 1_000));
    }
  }

  throw lastError;
}

async function resetSchema(pool: Pool): Promise<void> {
  await pool.query('drop table if exists xt_posts, xt_user_cursors cascade;');
}

async function applySchema(pool: Pool): Promise<void> {
  const sql = readFileSync(resolve(process.cwd(), 'sql/0001_xt_capture.sql'), 'utf8');
  await pool.query(sql);
}

function buildUser(handle: string): XUser {
  const ids: Record<string, string> = {
    handsdiff: '101',
    bicep_pump: '102',
    aelix0x: '103',
    oogway_defi: '104',
  };

  return {
    id: ids[handle] ?? '999',
    username: handle,
    name: handle,
  };
}

function buildTweet(
  id: string,
  overrides: Partial<XTweet> = {},
): XTweet {
  return {
    id,
    text: `post ${id}`,
    created_at: '2026-04-14T15:00:00.000Z',
    conversation_id: id,
    ...overrides,
  };
}

describe('runPollJob', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = createPool(databaseUrl);
    await waitForDatabase(pool);
  });

  beforeEach(async () => {
    await resetSchema(pool);
    await applySchema(pool);
  });

  afterAll(async () => {
    await resetSchema(pool);
    await pool.end();
  });

  it('stores the newest post id on first run without archiving historical posts', async () => {
    const posts = createPostsRepository(pool);
    const cursors = createCursorsRepository(pool);
    const lookupUsersByUsername = vi.fn(async (handles: string[]) => handles.map(buildUser));
    const fetchUserTimeline = vi.fn(
      async (): Promise<XApiResponse<XTweet[]>> => ({
        data: [buildTweet('1911111111111111112'), buildTweet('1911111111111111111')],
        includes: { media: [] },
      }),
    );

    await runPollJob({
      targets: TARGET_HANDLES,
      posts,
      cursors,
      lookupUsersByUsername,
      fetchUserTimeline,
      now: () => new Date('2026-04-14T15:10:00.000Z'),
    });

    const countResult = await pool.query<{ count: string }>('select count(*) from xt_posts');
    const cursorRows = await pool.query<{ x_username: string; last_seen_post_id: string | null }>(
      'select x_username, last_seen_post_id from xt_user_cursors order by x_username asc',
    );

    expect(countResult.rows[0]?.count).toBe('0');
    expect(cursorRows.rows).toHaveLength(4);
    expect(cursorRows.rows[0]?.last_seen_post_id).toBe('1911111111111111112');
  });

  it('archives newly returned posts on later runs and advances the cursor', async () => {
    const posts = createPostsRepository(pool);
    const cursors = createCursorsRepository(pool);
    const user = buildUser('handsdiff');

    await cursors.upsertCursor({
      xUserId: user.id,
      xUsername: user.username,
    });
    await cursors.markPollSuccess({
      xUserId: user.id,
      xUsername: user.username,
      lastSeenPostId: '1911111111111111110',
      polledAt: new Date('2026-04-14T15:00:00.000Z'),
    });

    const lookupUsersByUsername = vi.fn(async () => [user]);
    const fetchUserTimeline = vi.fn(
      async (): Promise<XApiResponse<XTweet[]>> => ({
        data: [
          buildTweet('1911111111111111112', {
            referenced_tweets: [{ id: '1888888888888888888', type: 'quoted' }],
          }),
          buildTweet('1911111111111111111'),
        ],
        includes: { media: [] },
      }),
    );

    await runPollJob({
      targets: ['handsdiff'],
      posts,
      cursors,
      lookupUsersByUsername,
      fetchUserTimeline,
      now: () => new Date('2026-04-14T15:10:00.000Z'),
    });

    const postRows = await pool.query<{
      x_post_id: string;
      is_quote: boolean;
    }>('select x_post_id, is_quote from xt_posts order by posted_at asc, x_post_id asc');
    const cursorRows = await pool.query<{ last_seen_post_id: string | null }>(
      "select last_seen_post_id from xt_user_cursors where x_username = 'handsdiff'",
    );

    expect(postRows.rows).toEqual([
      { x_post_id: '1911111111111111111', is_quote: false },
      { x_post_id: '1911111111111111112', is_quote: true },
    ]);
    expect(cursorRows.rows[0]?.last_seen_post_id).toBe('1911111111111111112');
  });

  it('records cursor errors for one user without blocking successful users', async () => {
    const posts = createPostsRepository(pool);
    const cursors = createCursorsRepository(pool);
    const lookupUsersByUsername = vi.fn(async () => [buildUser('handsdiff'), buildUser('bicep_pump')]);
    const fetchUserTimeline = vi.fn(async (userId: string): Promise<XApiResponse<XTweet[]>> => {
      if (userId === '101') {
        throw new Error('timeline fetch failed');
      }

      return {
        data: [buildTweet('1911111111111111112')],
        includes: { media: [] },
      };
    });

    await runPollJob({
      targets: ['handsdiff', 'bicep_pump'],
      posts,
      cursors,
      lookupUsersByUsername,
      fetchUserTimeline,
      now: () => new Date('2026-04-14T15:10:00.000Z'),
    });
    await runPollJob({
      targets: ['handsdiff', 'bicep_pump'],
      posts,
      cursors,
      lookupUsersByUsername,
      fetchUserTimeline,
      now: () => new Date('2026-04-14T15:11:00.000Z'),
    });

    const postRows = await pool.query<{ x_username: string }>('select x_username from xt_posts');
    const cursorRows = await pool.query<{
      x_username: string;
      last_error_message: string | null;
    }>(
      'select x_username, last_error_message from xt_user_cursors order by x_username asc',
    );

    expect(postRows.rows).toEqual([{ x_username: 'bicep_pump' }]);
    expect(cursorRows.rows).toEqual([
      { x_username: 'bicep_pump', last_error_message: null },
      { x_username: 'handsdiff', last_error_message: 'timeline fetch failed' },
    ]);
  });
});
