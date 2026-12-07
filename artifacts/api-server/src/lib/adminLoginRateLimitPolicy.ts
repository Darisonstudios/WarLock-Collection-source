import { createHash } from "node:crypto";

export function getAdminLoginBucketId(
  kind: "ip" | "email",
  value: string,
): string {
  const digest = createHash("sha256")
    .update(`${kind}:${value}`)
    .digest("hex");
  return `admin-login:${digest}`;
}

export function isAdminLoginRateLimited(
  attempts: number,
  maximumAttempts: number,
): boolean {
  return attempts > maximumAttempts;
}
