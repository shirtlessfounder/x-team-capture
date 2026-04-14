import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import type { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { createPool } from '../../../src/db/pool.js';
import { createCursorsRepository } from '../../../src/db/repositories/cursors-repository.js';
import { createPostsRepository } from '../../../src/db/repositories/posts-repository.js';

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

describe('database repositories', () => {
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

  it('upserts user cursors', async () => {
    const cursorsRepository = createCursorsRepository(pool);

    const cursor = await cursorsRepository.upsertCursor({
      xUserId: '101',
      xUsername: 'handsdiff',
    });

    expect(cursor.xUserId).toBe('101');
    expect(cursor.xUsername).toBe('handsdiff');
  });

  it('records cursor success and failure state', async () => {
    const cursorsRepository = createCursorsRepository(pool);

    await cursorsRepository.upsertCursor({
      xUserId: '101',
      xUsername: 'handsdiff',
    });

    const success = await cursorsRepository.markPollSuccess({
      xUserId: '101',
      xUsername: 'handsdiff',
      lastSeenPostId: '1911111111111111111',
      polledAt: new Date('2026-04-14T15:05:00.000Z'),
    });
    const failed = await cursorsRepository.markPollFailure({
      xUserId: '101',
      message: 'timeline fetch failed',
      failedAt: new Date('2026-04-14T15:06:00.000Z'),
    });

    expect(success.lastSeenPostId).toBe('1911111111111111111');
    expect(success.lastPolledAt?.toISOString()).toBe('2026-04-14T15:05:00.000Z');
    expect(failed.lastErrorMessage).toBe('timeline fetch failed');
    expect(failed.lastErrorAt?.toISOString()).toBe('2026-04-14T15:06:00.000Z');
  });

  it('inserts posts', async () => {
    const postsRepository = createPostsRepository(pool);

    const post = await postsRepository.insertPost({
      xPostId: '1911111111111111111',
      xUserId: '101',
      xUsername: 'handsdiff',
      xName: 'Hands Diff',
      postUrl: 'https://x.com/handsdiff/status/1911111111111111111',
      text: 'hello world',
      postedAt: new Date('2026-04-14T15:00:00.000Z'),
      conversationId: '1911111111111111111',
      isQuote: false,
      quotedPostId: null,
      media: [],
      rawPayload: { id: '1911111111111111111' },
    });

    expect(post.xPostId).toBe('1911111111111111111');
    expect(post.isQuote).toBe(false);
  });

  it('upserts duplicate posts by x post id', async () => {
    const postsRepository = createPostsRepository(pool);

    const inserted = await postsRepository.insertPost({
      xPostId: '1911111111111111111',
      xUserId: '101',
      xUsername: 'handsdiff',
      xName: 'Hands Diff',
      postUrl: 'https://x.com/handsdiff/status/1911111111111111111',
      text: 'hello world',
      postedAt: new Date('2026-04-14T15:00:00.000Z'),
      conversationId: '1911111111111111111',
      isQuote: false,
      quotedPostId: null,
      media: [],
      rawPayload: { id: '1911111111111111111', version: 1 },
    });
    const duplicate = await postsRepository.insertPost({
      xPostId: '1911111111111111111',
      xUserId: '101',
      xUsername: 'handsdiff',
      xName: 'Hands Diff Updated',
      postUrl: 'https://x.com/handsdiff/status/1911111111111111111',
      text: 'hello world updated',
      postedAt: new Date('2026-04-14T15:00:00.000Z'),
      conversationId: '1911111111111111111',
      isQuote: true,
      quotedPostId: '1910000000000000000',
      media: [{ mediaKey: '3_1', type: 'photo' }],
      rawPayload: { id: '1911111111111111111', version: 2 },
    });

    const countResult = await pool.query<{ count: string }>('select count(*) from xt_posts');

    expect(duplicate.id).toBe(inserted.id);
    expect(duplicate.isQuote).toBe(true);
    expect(duplicate.quotedPostId).toBe('1910000000000000000');
    expect(countResult.rows[0]?.count).toBe('1');
  });
});
