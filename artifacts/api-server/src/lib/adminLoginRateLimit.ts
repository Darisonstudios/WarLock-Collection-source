import { pool } from "@workspace/db";
import { ensureSessionStoreReady } from "./session";
import {
  getAdminLoginBucketId,
  isAdminLoginRateLimited,
} from "./adminLoginRateLimitPolicy";

const WINDOW_SECONDS = 15 * 60;
const IP_MAX_ATTEMPTS = 30;
const EMAIL_MAX_ATTEMPTS = 10;

const incrementBucketSql = `
  INSERT INTO "session" AS rate_limit_bucket ("sid", "sess", "expire")
  VALUES ($1, json_build_object('count', 1), NOW() + ($2 * INTERVAL '1 second'))
  ON CONFLICT ("sid") DO UPDATE
  SET "sess" = CASE
        WHEN rate_limit_bucket."expire" <= NOW() THEN EXCLUDED."sess"
        ELSE json_build_object(
          'count',
          COALESCE((rate_limit_bucket."sess"->>'count')::integer, 0) + 1
        )
      END,
      "expire" = CASE
        WHEN rate_limit_bucket."expire" <= NOW() THEN EXCLUDED."expire"
        ELSE rate_limit_bucket."expire"
      END
  RETURNING ("sess"->>'count')::integer AS attempts, "expire" AS expires_at
`;

async function incrementBucket(sid: string): Promise<{
  attempts: number;
  expiresAt: Date;
}> {
  const result = await pool.query<{ attempts: number; expires_at: Date }>(
    incrementBucketSql,
    [sid, WINDOW_SECONDS],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Admin login rate-limit update returned no row.");
  return { attempts: row.attempts, expiresAt: row.expires_at };
}

export async function consumeAdminLoginAttempt(
  ipAddress: string,
  email: string | undefined,
): Promise<{ limited: boolean; retryAfterSeconds: number }> {
  await ensureSessionStoreReady();

  const ipBucket = await incrementBucket(
    getAdminLoginBucketId("ip", ipAddress),
  );
  if (isAdminLoginRateLimited(ipBucket.attempts, IP_MAX_ATTEMPTS)) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((ipBucket.expiresAt.getTime() - Date.now()) / 1000),
      ),
    };
  }

  if (!email) return { limited: false, retryAfterSeconds: 0 };

  const emailBucket = await incrementBucket(
    getAdminLoginBucketId("email", email.trim().toLowerCase()),
  );
  if (!isAdminLoginRateLimited(emailBucket.attempts, EMAIL_MAX_ATTEMPTS)) {
    return { limited: false, retryAfterSeconds: 0 };
  }

  return {
    limited: true,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((emailBucket.expiresAt.getTime() - Date.now()) / 1000),
    ),
  };
}
