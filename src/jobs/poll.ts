import type { CursorRecord } from '../db/repositories/cursors-repository.js';
import type { InsertPostInput } from '../db/repositories/posts-repository.js';
import { buildMediaMap, normalizeTimelineTweet } from '../x/timelines.js';
import type { XApiResponse, XTweet, XUser } from '../x/types.js';

type PostsRepository = {
  insertPost(input: InsertPostInput): Promise<unknown>;
};

type CursorsRepository = {
  upsertCursor(input: { xUserId: string; xUsername: string }): Promise<CursorRecord>;
  markPollSuccess(input: {
    xUserId: string;
    xUsername: string;
    lastSeenPostId: string | null;
    polledAt: Date;
  }): Promise<unknown>;
  markPollFailure(input: {
    xUserId: string;
    message: string;
    failedAt: Date;
  }): Promise<unknown>;
};

type LookupUsersByUsername = (handles: string[]) => Promise<XUser[]>;
type FetchUserTimeline = (
  userId: string,
  input: { sinceId?: string | undefined },
) => Promise<XApiResponse<XTweet[]>>;

function comparePostIds(left: string, right: string): number {
  const leftId = BigInt(left);
  const rightId = BigInt(right);

  if (leftId === rightId) {
    return 0;
  }

  return leftId > rightId ? 1 : -1;
}

function getNewestPostId(tweets: XTweet[]): string | null {
  let newest: string | null = null;

  for (const tweet of tweets) {
    if (newest === null || comparePostIds(tweet.id, newest) > 0) {
      newest = tweet.id;
    }
  }

  return newest;
}

function sortTweetsOldestFirst(tweets: XTweet[]): XTweet[] {
  return [...tweets].sort((left, right) => {
    const leftTime = Date.parse(left.created_at ?? '') || 0;
    const rightTime = Date.parse(right.created_at ?? '') || 0;

    if (leftTime === rightTime) {
      return comparePostIds(left.id, right.id);
    }

    return leftTime - rightTime;
  });
}

export async function runPollJob(input: {
  targets: readonly string[] | string[];
  posts: PostsRepository;
  cursors: CursorsRepository;
  lookupUsersByUsername: LookupUsersByUsername;
  fetchUserTimeline: FetchUserTimeline;
  now?: () => Date;
}): Promise<void> {
  const users = await input.lookupUsersByUsername([...input.targets]);
  const runAt = input.now?.() ?? new Date();

  for (const user of users) {
    const cursor = await input.cursors.upsertCursor({
      xUserId: user.id,
      xUsername: user.username,
    });

    try {
      const timeline = await input.fetchUserTimeline(user.id, {
        sinceId: cursor.lastSeenPostId ?? undefined,
      });
      const tweets = timeline.data ?? [];
      const newestPostId = getNewestPostId(tweets) ?? cursor.lastSeenPostId ?? null;

      if (cursor.lastSeenPostId === null) {
        await input.cursors.markPollSuccess({
          xUserId: user.id,
          xUsername: user.username,
          lastSeenPostId: newestPostId,
          polledAt: runAt,
        });
        continue;
      }

      const mediaByKey = buildMediaMap(timeline.includes?.media);

      for (const tweet of sortTweetsOldestFirst(tweets)) {
        const normalized = normalizeTimelineTweet(tweet, mediaByKey, user);

        await input.posts.insertPost({
          xPostId: normalized.xPostId,
          xUserId: normalized.xUserId,
          xUsername: normalized.xUsername,
          xName: normalized.xName,
          postUrl: normalized.postUrl,
          text: normalized.text,
          postedAt: normalized.postedAt,
          conversationId: normalized.conversationId,
          isQuote: normalized.isQuote,
          quotedPostId: normalized.quotedPostId,
          media: normalized.media,
          rawPayload: normalized.rawPayload,
        });
      }

      await input.cursors.markPollSuccess({
        xUserId: user.id,
        xUsername: user.username,
        lastSeenPostId: newestPostId,
        polledAt: runAt,
      });
    } catch (error) {
      await input.cursors.markPollFailure({
        xUserId: user.id,
        message: error instanceof Error ? error.message : String(error),
        failedAt: runAt,
      });
    }
  }
}
