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
});
