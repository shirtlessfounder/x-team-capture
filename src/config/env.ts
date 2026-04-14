import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  X_BEARER_TOKEN: z.string().min(1),
  POLL_INTERVAL_MINUTES: z.coerce.number().int().positive().default(10),
  AWS_RDS_CA_CERT_PATH: z.string().optional(),
});

export type AppEnv = {
  databaseUrl: string;
  xBearerToken: string;
  pollIntervalMinutes: number;
  awsRdsCaCertPath: string | undefined;
};

export function loadEnv(input: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = EnvSchema.parse(input);

  return {
    databaseUrl: parsed.DATABASE_URL,
    xBearerToken: parsed.X_BEARER_TOKEN,
    pollIntervalMinutes: parsed.POLL_INTERVAL_MINUTES,
    awsRdsCaCertPath: parsed.AWS_RDS_CA_CERT_PATH,
  };
}
