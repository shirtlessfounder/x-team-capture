import type { Queryable } from '../pool.js';

type DbDate = Date | string | null;

type PostRow = {
  id: number;
  x_post_id: string;
  x_user_id: string;
  x_username: string;
  x_name: string | null;
  post_url: string;
  text: string | null;
  posted_at: DbDate;
  conversation_id: string | null;
  is_quote: boolean;
  quoted_post_id: string | null;
  media: unknown;
  raw_payload: unknown;
  first_seen_at: DbDate;
  created_at: DbDate;
  updated_at: DbDate;
};

export type PostRecord = {
  id: number;
  xPostId: string;
  xUserId: string;
  xUsername: string;
  xName: string | null;
  postUrl: string;
  text: string | null;
  postedAt: Date | null;
  conversationId: string | null;
  isQuote: boolean;
  quotedPostId: string | null;
  media: unknown;
  rawPayload: unknown;
  firstSeenAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
};

export type InsertPostInput = {
  xPostId: string;
  xUserId: string;
  xUsername: string;
  xName?: string | null;
  postUrl: string;
  text?: string | null;
  postedAt: Date;
  conversationId?: string | null;
  isQuote: boolean;
  quotedPostId?: string | null;
  media: unknown[];
  rawPayload: unknown;
};

function toDate(value: DbDate): Date | null {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value : new Date(value);
}

function mapPostRow(row: PostRow): PostRecord {
  return {
    id: row.id,
    xPostId: row.x_post_id,
    xUserId: row.x_user_id,
    xUsername: row.x_username,
    xName: row.x_name,
    postUrl: row.post_url,
    text: row.text,
    postedAt: toDate(row.posted_at),
    conversationId: row.conversation_id,
    isQuote: row.is_quote,
    quotedPostId: row.quoted_post_id,
    media: row.media,
    rawPayload: row.raw_payload,
    firstSeenAt: toDate(row.first_seen_at),
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

function requireRow<T>(row: T | undefined, message: string): T {
  if (row === undefined) {
    throw new Error(message);
  }

  return row;
}

export function createPostsRepository(db: Queryable) {
  return {
    async insertPost(input: InsertPostInput): Promise<PostRecord> {
      const result = await db.query<PostRow>(
        `
          insert into xt_posts (
            x_post_id,
            x_user_id,
            x_username,
            x_name,
            post_url,
            text,
            posted_at,
            conversation_id,
            is_quote,
            quoted_post_id,
            media,
            raw_payload
          )
          values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12::jsonb)
          on conflict (x_post_id) do update
          set
            x_user_id = excluded.x_user_id,
            x_username = excluded.x_username,
            x_name = excluded.x_name,
            post_url = excluded.post_url,
            text = excluded.text,
            posted_at = excluded.posted_at,
            conversation_id = excluded.conversation_id,
            is_quote = excluded.is_quote,
            quoted_post_id = excluded.quoted_post_id,
            media = excluded.media,
            raw_payload = excluded.raw_payload,
            updated_at = now()
          returning *
        `,
        [
          input.xPostId,
          input.xUserId,
          input.xUsername,
          input.xName ?? null,
          input.postUrl,
          input.text ?? null,
          input.postedAt,
          input.conversationId ?? null,
          input.isQuote,
          input.quotedPostId ?? null,
          JSON.stringify(input.media),
          JSON.stringify(input.rawPayload),
        ],
      );

      return mapPostRow(requireRow(result.rows[0], 'failed to insert post'));
    },

    async findPostByXPostId(xPostId: string): Promise<PostRecord | null> {
      const result = await db.query<PostRow>(
        `
          select *
          from xt_posts
          where x_post_id = $1
          limit 1
        `,
        [xPostId],
      );

      return result.rows[0] ? mapPostRow(result.rows[0]) : null;
    },
  };
}
