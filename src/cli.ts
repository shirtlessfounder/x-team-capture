import { fileURLToPath } from 'node:url';

import { loadEnv } from './config/env.js';
import { TARGET_HANDLES } from './config/targets.js';
import { createPool } from './db/pool.js';
import { createCursorsRepository } from './db/repositories/cursors-repository.js';
import { createPostsRepository } from './db/repositories/posts-repository.js';
import { runPollJob } from './jobs/poll.js';
import { logger } from './observability/logger.js';
import { fetchUserTimeline, lookupUsersByUsername } from './x/timelines.js';

export async function runCli(args: string[] = process.argv.slice(2)): Promise<void> {
  const command = args[0];

  if (command !== 'poll' || args.length !== 1) {
    throw new Error('Usage: pnpm cli poll');
  }

  const env = loadEnv();
  const pool = createPool(env.databaseUrl, {
    awsRdsCaCertPath: env.awsRdsCaCertPath,
  });
  const posts = createPostsRepository(pool);
  const cursors = createCursorsRepository(pool);

  try {
    await runPollJob({
      targets: TARGET_HANDLES,
      posts,
      cursors,
      lookupUsersByUsername: (handles) =>
        lookupUsersByUsername(handles, {
          bearerToken: env.xBearerToken,
        }),
      fetchUserTimeline: (userId, input) =>
        fetchUserTimeline(userId, {
          bearerToken: env.xBearerToken,
          sinceId: input.sinceId,
        }),
    });
  } finally {
    await pool.end();
  }
}

const isMainModule =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];

if (isMainModule) {
  runCli().catch((error: unknown) => {
    logger.error('cli command failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exitCode = 1;
  });
}
