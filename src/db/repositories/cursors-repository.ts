import type { Queryable } from '../pool.js';

type DbDate = Date | string | null;

type CursorRow = {
  id: number;
  x_user_id: string;
  x_username: string;
  last_seen_post_id: string | null;
  last_polled_at: DbDate;
  last_error_at: DbDate;
  last_error_message: string | null;
  created_at: DbDate;
  updated_at: DbDate;
};

export type CursorRecord = {
  id: number;
  xUserId: string;
  xUsername: string;
  lastSeenPostId: string | null;
  lastPolledAt: Date | null;
  lastErrorAt: Date | null;
  lastErrorMessage: string | null;
  createdAt: Date | null;
  updatedAt: Date | null;
};

function toDate(value: DbDate): Date | null {
  if (value === null) {
    return null;
  }

  return value instanceof Date ? value : new Date(value);
}

function mapCursorRow(row: CursorRow): CursorRecord {
  return {
    id: row.id,
    xUserId: row.x_user_id,
    xUsername: row.x_username,
    lastSeenPostId: row.last_seen_post_id,
    lastPolledAt: toDate(row.last_polled_at),
    lastErrorAt: toDate(row.last_error_at),
    lastErrorMessage: row.last_error_message,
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

export function createCursorsRepository(db: Queryable) {
  return {
    async upsertCursor(input: {
      xUserId: string;
      xUsername: string;
    }): Promise<CursorRecord> {
      const result = await db.query<CursorRow>(
        `
          insert into xt_user_cursors (
            x_user_id,
            x_username
          )
          values ($1, $2)
          on conflict (x_user_id) do update
          set
            x_username = excluded.x_username,
            updated_at = now()
          returning *
        `,
        [input.xUserId, input.xUsername],
      );

      return mapCursorRow(requireRow(result.rows[0], 'failed to upsert cursor'));
    },

    async markPollSuccess(input: {
      xUserId: string;
      xUsername: string;
      lastSeenPostId: string | null;
      polledAt: Date;
    }): Promise<CursorRecord> {
      const result = await db.query<CursorRow>(
        `
          update xt_user_cursors
          set
            x_username = $2,
            last_seen_post_id = $3,
            last_polled_at = $4,
            last_error_at = null,
            last_error_message = null,
            updated_at = now()
          where x_user_id = $1
          returning *
        `,
        [input.xUserId, input.xUsername, input.lastSeenPostId, input.polledAt],
      );

      return mapCursorRow(requireRow(result.rows[0], `cursor ${input.xUserId} not found`));
    },

    async markPollFailure(input: {
      xUserId: string;
      message: string;
      failedAt: Date;
    }): Promise<CursorRecord> {
      const result = await db.query<CursorRow>(
        `
          update xt_user_cursors
          set
            last_error_at = $2,
            last_error_message = $3,
            updated_at = now()
          where x_user_id = $1
          returning *
        `,
        [input.xUserId, input.failedAt, input.message],
      );

      return mapCursorRow(requireRow(result.rows[0], `cursor ${input.xUserId} not found`));
    },

    async listCursors(): Promise<CursorRecord[]> {
      const result = await db.query<CursorRow>(
        `
          select *
          from xt_user_cursors
          order by x_username asc
        `,
      );

      return result.rows.map(mapCursorRow);
    },
  };
}
