import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

export const ORDER_ACCESS_COOKIE_NAME = "wlc_order_access";
export const ORDER_ACCESS_TTL_SECONDS = 30 * 24 * 60 * 60;

const MAX_ORDER_ACCESS_GRANTS = 20;

type OrderAccessGrant = {
  orderNumber: string;
  reference: string;
  expiresAt: number;
};

type OrderAccessPayload = {
  v: 1;
  grants: OrderAccessGrant[];
};

export function deriveOrderAccessSecret(sessionSecret: string): string {
  if (!sessionSecret) return "";

  return Buffer.from(
    hkdfSync(
      "sha256",
      sessionSecret,
      "warlock-collection",
      "order-access-v1",
      32,
    ),
  ).toString("base64url");
}

function isOrderAccessGrant(value: unknown): value is OrderAccessGrant {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const grant = value as Record<string, unknown>;

  return (
    typeof grant.orderNumber === "string" &&
    grant.orderNumber.length > 0 &&
    grant.orderNumber.length <= 128 &&
    typeof grant.reference === "string" &&
    grant.reference.length > 0 &&
    grant.reference.length <= 128 &&
    Number.isSafeInteger(grant.expiresAt)
  );
}

function verifyOrderAccessToken(
  token: string | undefined,
  secret: string,
  now: number,
): OrderAccessPayload | null {
  if (!token || !secret) return null;

  const parts = token.split(".");
  if (
    parts.length !== 2 ||
    !/^[A-Za-z0-9_-]+$/.test(parts[0]) ||
    !/^[A-Za-z0-9_-]+$/.test(parts[1])
  ) {
    return null;
  }

  const [encodedPayload, encodedSignature] = parts;
  const payloadBytes = Buffer.from(encodedPayload, "base64url");
  if (payloadBytes.toString("base64url") !== encodedPayload) return null;

  const signature = Buffer.from(encodedSignature, "base64url");
  if (signature.toString("base64url") !== encodedSignature) return null;

  const expectedSignature = createHmac("sha256", secret)
    .update(`warlock-order-access-v1:${encodedPayload}`)
    .digest();
  if (
    signature.length !== expectedSignature.length ||
    !timingSafeEqual(signature, expectedSignature)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(payloadBytes.toString("utf8")) as unknown;
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return null;
    }

    const parsed = payload as Record<string, unknown>;
    if (
      parsed.v !== 1 ||
      !Array.isArray(parsed.grants) ||
      parsed.grants.length > MAX_ORDER_ACCESS_GRANTS ||
      !parsed.grants.every(isOrderAccessGrant)
    ) {
      return null;
    }

    const nowSeconds = Math.floor(now / 1000);
    if (parsed.grants.some((grant) => grant.expiresAt > nowSeconds + ORDER_ACCESS_TTL_SECONDS)) {
      return null;
    }

    return {
      v: 1,
      grants: parsed.grants.filter((grant) => grant.expiresAt > nowSeconds),
    };
  } catch {
    return null;
  }
}

export function issueOrderAccessToken(
  currentToken: string | undefined,
  orderNumber: string,
  reference: string,
  secret: string,
  now = Date.now(),
): string {
  const nowSeconds = Math.floor(now / 1000);
  const existing = verifyOrderAccessToken(currentToken, secret, now);
  const grants = (existing?.grants ?? []).filter(
    (grant) => grant.expiresAt > nowSeconds,
  );

  grants.push({
    orderNumber,
    reference,
    expiresAt: nowSeconds + ORDER_ACCESS_TTL_SECONDS,
  });

  const payload: OrderAccessPayload = {
    v: 1,
    grants: grants.slice(-MAX_ORDER_ACCESS_GRANTS),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(`warlock-order-access-v1:${encodedPayload}`)
    .digest("base64url");

  return `${encodedPayload}.${signature}`;
}

export function hasOrderAccess(
  token: string | undefined,
  requirement: { orderNumber?: string; reference?: string },
  secret: string,
  now = Date.now(),
): boolean {
  if (!requirement.orderNumber && !requirement.reference) return false;

  const payload = verifyOrderAccessToken(token, secret, now);
  if (!payload) return false;

  const nowSeconds = Math.floor(now / 1000);
  return payload.grants.some(
    (grant) =>
      grant.expiresAt > nowSeconds &&
      (!requirement.orderNumber || grant.orderNumber === requirement.orderNumber) &&
      (!requirement.reference || grant.reference === requirement.reference),
  );
}

export function orderAccessGuard(
  parameter: "orderNumber" | "reference",
  secret: string,
): RequestHandler {
  return (req, res, next) => {
    const rawValue = req.params[parameter];
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
    const requirement =
      parameter === "orderNumber"
        ? { orderNumber: value }
        : { reference: value };

    if (!hasOrderAccess(readOrderAccessCookie(req.headers.cookie), requirement, secret)) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    next();
  };
}

export function readOrderAccessCookie(cookieHeader: string | undefined): string | undefined {
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== ORDER_ACCESS_COOKIE_NAME) {
      continue;
    }

    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }

  return undefined;
}
