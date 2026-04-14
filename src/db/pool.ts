import { readFileSync } from 'node:fs';

import { Pool } from 'pg';

export type Queryable = Pick<Pool, 'query'>;

export function createPool(
  databaseUrl: string,
  options: { awsRdsCaCertPath?: string | undefined } = {},
): Pool {
  const ssl =
    options.awsRdsCaCertPath && options.awsRdsCaCertPath.length > 0
      ? {
          ca: readFileSync(options.awsRdsCaCertPath, 'utf8'),
          rejectUnauthorized: true,
        }
      : undefined;

  return new Pool({
    connectionString: databaseUrl,
    ssl,
  });
}
