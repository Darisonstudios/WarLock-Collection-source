import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { deflateSync } from "node:zlib";
import express from "express";
import {
  getTrustedUnitPrice,
  isValidCartQuantity,
  isVariantForProduct,
  parseCartItemInput,
  parseCheckoutCartItems,
} from "../src/lib/cartValidation";
import {
  getAdminLoginBucketId,
  isAdminLoginRateLimited,
} from "../src/lib/adminLoginRateLimitPolicy";
import {
  deriveOrderAccessSecret,
  hasOrderAccess,
  issueOrderAccessToken,
  orderAccessGuard,
  ORDER_ACCESS_TTL_SECONDS,
  readOrderAccessCookie,
} from "../src/lib/orderAccess";
import worker, {
  detectImageContentType,
} from "../../../cloudflare/upload-worker/src/index";

function ascii(value: string): number[] {
  return Array.from(value, (character) => character.charCodeAt(0));
}

function bigEndian32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function pngCrc32(data: number[]): number[] {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return bigEndian32((crc ^ 0xffffffff) >>> 0);
}

function littleEndian32(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

function makePng(): Uint8Array {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const appendChunk = (name: string, content: number[]) => {
    const chunkData = [...ascii(name), ...content];
    bytes.push(
      ...bigEndian32(content.length),
      ...chunkData,
      ...pngCrc32(chunkData),
    );
  };
  appendChunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  appendChunk("IDAT", Array.from(deflateSync(Buffer.from([0, 0, 0, 0, 0]))));
  appendChunk("IEND", []);
  return Uint8Array.from(bytes);
}

const png = makePng();
const jpeg = Uint8Array.from([
  0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 1, 0, 1, 3,
  1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0,
  0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 1, 0xff, 0xd9,
]);
const webp = new Uint8Array(30);
webp.set(ascii("RIFF"), 0);
webp.set(littleEndian32(webp.length - 8), 4);
webp.set(ascii("WEBPVP8X"), 8);
webp.set(littleEndian32(10), 16);
const gif = Uint8Array.from([
  ...ascii("GIF89a"), 1, 0, 1, 0, 0, 0, 0,
  0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0,
  2, 1, 0, 0, 0x3b,
]);
const bmp = Uint8Array.from([
  0x42, 0x4d, ...littleEndian32(30), 0, 0, 0, 0, ...littleEndian32(26),
  ...littleEndian32(12), 1, 0, 1, 0, 1, 0, 24, 0, 0, 0, 0, 0,
]);
const avif = Uint8Array.from([
  ...bigEndian32(20), ...ascii("ftypavif"), 0, 0, 0, 0, ...ascii("avif"),
  ...bigEndian32(8), ...ascii("mdat"),
]);

function createUploadToken(
  payload: { v: number; key: string; contentType: string; size: number; exp: number },
  secret: string,
): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function changeUnusedBase64UrlBit(value: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const finalCharacter = value.at(-1);
  const finalIndex = finalCharacter ? alphabet.indexOf(finalCharacter) : -1;
  assert.ok(finalIndex >= 0);
  assert.notEqual(value.length % 4, 0);
  return `${value.slice(0, -1)}${alphabet[finalIndex ^ 1]}`;
}

test("cart validation accepts only bounded positive integer quantities", () => {
  assert.equal(isValidCartQuantity(1), true);
  assert.equal(isValidCartQuantity(20), true);
  assert.equal(isValidCartQuantity(0), false);
  assert.equal(isValidCartQuantity(-1), false);
  assert.equal(isValidCartQuantity(1.5), false);
  assert.equal(isValidCartQuantity(21), false);
  assert.deepEqual(parseCartItemInput({ productId: 7 }), {
    productId: 7,
    variantId: undefined,
    quantity: 1,
  });
  assert.equal(parseCartItemInput({ productId: 7, variantId: 3, quantity: 2 }).variantId, 3);
  assert.equal(parseCartItemInput({ productId: 7, variantId: 3.5 }), null);

  const validItem = {
    itemId: "cart-item-1",
    productId: 7,
    variantId: 3,
    quantity: 2,
  };
  assert.deepEqual(parseCheckoutCartItems([validItem]), [validItem]);
  assert.equal(
    parseCheckoutCartItems([validItem, { ...validItem, itemId: "bad", quantity: 1.5 }]),
    null,
  );
  assert.equal(
    parseCheckoutCartItems([validItem, { ...validItem, itemId: "duplicate" }]),
    null,
  );
  assert.equal(parseCheckoutCartItems([{ ...validItem, variantId: undefined }]), null);
});

test("cart prices and variant ownership are derived from trusted records", () => {
  assert.equal(
    getTrustedUnitPrice(
      { price: "100.00", salePrice: "80.00" },
      { priceOverride: null },
    ),
    80,
  );
  assert.equal(
    getTrustedUnitPrice(
      { price: "100.00", salePrice: "80.00" },
      { priceOverride: "75.55" },
    ),
    75.55,
  );
  assert.equal(
    getTrustedUnitPrice({ price: "invalid", salePrice: null }, { priceOverride: null }),
    null,
  );
  assert.equal(isVariantForProduct(7, 7), true);
  assert.equal(isVariantForProduct(8, 7), false);
});

test("admin login buckets are hashed and rate limits activate after the threshold", () => {
  const first = getAdminLoginBucketId("email", "admin@example.test");
  assert.equal(first, getAdminLoginBucketId("email", "admin@example.test"));
  assert.notEqual(first, getAdminLoginBucketId("ip", "admin@example.test"));
  assert.equal(first.includes("admin@example.test"), false);
  assert.equal(isAdminLoginRateLimited(10, 10), false);
  assert.equal(isAdminLoginRateLimited(11, 10), true);
});

test("order access requires a valid signed, unexpired capability", () => {
  const rootSecret = "local-session-root-secret";
  const secret = deriveOrderAccessSecret(rootSecret);
  const now = Date.now();
  const token = issueOrderAccessToken(undefined, "WLC-ORDER-1", "WLC-1-123", secret, now);

  assert.notEqual(secret, rootSecret);
  assert.equal(deriveOrderAccessSecret(rootSecret), secret);
  assert.equal(
    hasOrderAccess(token, { orderNumber: "WLC-ORDER-1" }, rootSecret, now),
    false,
  );
  assert.equal(hasOrderAccess(token, { orderNumber: "WLC-ORDER-1" }, secret, now), true);
  assert.equal(hasOrderAccess(token, { reference: "WLC-1-123" }, secret, now), true);
  assert.equal(hasOrderAccess(token, { orderNumber: "WLC-ORDER-2" }, secret, now), false);
  assert.equal(hasOrderAccess(token, { reference: "WLC-1-999" }, secret, now), false);
  assert.equal(
    readOrderAccessCookie(`connect.sid=ignored; wlc_order_access=${encodeURIComponent(token)}`),
    token,
  );

  const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
  assert.equal(hasOrderAccess(tampered, { orderNumber: "WLC-ORDER-1" }, secret, now), false);

  const [encodedPayload, encodedSignature] = token.split(".");
  const meaningfulSignature = `${encodedSignature[0] === "A" ? "B" : "A"}${encodedSignature.slice(1)}`;
  assert.equal(
    hasOrderAccess(
      `${encodedPayload}.${meaningfulSignature}`,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now,
    ),
    false,
  );

  const trailingSignatureAlias = changeUnusedBase64UrlBit(encodedSignature);
  assert.deepEqual(
    Buffer.from(trailingSignatureAlias, "base64url"),
    Buffer.from(encodedSignature, "base64url"),
  );
  assert.equal(
    hasOrderAccess(
      `${encodedPayload}.${trailingSignatureAlias}`,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now,
    ),
    false,
  );
  assert.equal(
    hasOrderAccess(
      `${encodedPayload}=.${encodedSignature}`,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now,
    ),
    false,
  );
  assert.equal(
    hasOrderAccess(
      `${encodedPayload}.${encodedSignature}=`,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now,
    ),
    false,
  );

  let payloadBytes = Buffer.from(encodedPayload, "base64url");
  if (payloadBytes.length % 3 === 0) {
    payloadBytes = Buffer.concat([payloadBytes, Buffer.from(" ")]);
  }
  const canonicalPayloadWithWhitespace = payloadBytes.toString("base64url");
  const trailingPayloadAlias = changeUnusedBase64UrlBit(canonicalPayloadWithWhitespace);
  assert.deepEqual(
    Buffer.from(trailingPayloadAlias, "base64url"),
    payloadBytes,
  );
  const payloadAliasSignature = createHmac("sha256", secret)
    .update(`warlock-order-access-v1:${trailingPayloadAlias}`)
    .digest("base64url");
  assert.equal(
    hasOrderAccess(
      `${trailingPayloadAlias}.${payloadAliasSignature}`,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now,
    ),
    false,
  );

  assert.equal(
    hasOrderAccess(
      token,
      { orderNumber: "WLC-ORDER-1" },
      secret,
      now + ORDER_ACCESS_TTL_SECONDS * 1000 + 1,
    ),
    false,
  );

  const secondOrder = issueOrderAccessToken(
    token,
    "WLC-ORDER-2",
    "WLC-2-456",
    secret,
    now + 10 * 24 * 60 * 60 * 1000,
  );
  const afterFirstExpiry = now + (ORDER_ACCESS_TTL_SECONDS + 1) * 1000;
  assert.equal(hasOrderAccess(secondOrder, { orderNumber: "WLC-ORDER-1" }, secret, afterFirstExpiry), false);
  assert.equal(hasOrderAccess(secondOrder, { orderNumber: "WLC-ORDER-2" }, secret, afterFirstExpiry), true);
});

test("order endpoints reject missing and mismatched capabilities before returning PII", async () => {
  const secret = deriveOrderAccessSecret("local-session-root-secret");
  const token = issueOrderAccessToken(undefined, "WLC-ORDER-1", "WLC-1-123", secret);
  const app = express();
  app.get(
    "/orders/:orderNumber",
    orderAccessGuard("orderNumber", secret),
    (_req, res) => res.json({ customerEmail: "private@example.test" }),
  );
  app.get(
    "/verify/:reference",
    orderAccessGuard("reference", secret),
    (_req, res) => res.json({ customerEmail: "private@example.test" }),
  );

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const deniedRequests = [
      fetch(`${baseUrl}/orders/WLC-ORDER-1`),
      fetch(`${baseUrl}/verify/WLC-1-123`),
      fetch(`${baseUrl}/orders/WLC-ORDER-2`, {
        headers: { Cookie: `wlc_order_access=${token}` },
      }),
      fetch(`${baseUrl}/verify/WLC-1-999`, {
        headers: { Cookie: `wlc_order_access=${token}` },
      }),
    ];

    for (const request of deniedRequests) {
      const response = await request;
      const body = await response.text();
      assert.equal(response.status, 404);
      assert.equal(body.includes("private@example.test"), false);
    }

    const allowed = await fetch(`${baseUrl}/orders/WLC-ORDER-1`, {
      headers: { Cookie: `wlc_order_access=${token}` },
    });
    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), { customerEmail: "private@example.test" });

    const verified = await fetch(`${baseUrl}/verify/WLC-1-123`, {
      headers: { Cookie: `wlc_order_access=${token}` },
    });
    assert.equal(verified.status, 200);
    assert.deepEqual(await verified.json(), { customerEmail: "private@example.test" });
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("Worker identifies supported image signatures and rejects malformed data", () => {
  assert.equal(detectImageContentType(jpeg), "image/jpeg");
  assert.equal(detectImageContentType(png), "image/png");
  assert.equal(detectImageContentType(webp), "image/webp");
  assert.equal(detectImageContentType(gif), "image/gif");
  assert.equal(detectImageContentType(avif), "image/avif");
  assert.equal(detectImageContentType(bmp), "image/bmp");
  assert.equal(detectImageContentType(jpeg.subarray(0, 9)), null);
  assert.equal(detectImageContentType(png.subarray(0, 20)), null);
  const corruptPng = png.slice();
  corruptPng[corruptPng.length - 5] ^= 0xff;
  assert.equal(detectImageContentType(corruptPng), null);
  assert.equal(detectImageContentType(bmp.subarray(0, 26)), null);
  assert.equal(detectImageContentType(new TextEncoder().encode("not an image")), null);
});

test("Worker rejects an image whose bytes do not match its signed MIME type", async () => {
  const secret = "local-test-secret";
  const payload = {
    v: 1,
    key: "private/uploads/123e4567-e89b-42d3-a456-426614174000",
    contentType: "image/jpeg",
    size: png.byteLength,
    exp: Math.floor(Date.now() / 1000) + 60,
  };
  let putCalls = 0;
  const env = {
    UPLOAD_TOKEN_SECRET: secret,
    ALLOWED_ORIGINS: "https://warlockcollection.com",
    WARLOCK_BUCKET: {
      async put() {
        putCalls += 1;
        return {};
      },
    },
  };
  const response = await worker.fetch(
    new Request("https://worker.test/upload", {
      method: "PUT",
      headers: {
        Origin: "https://warlockcollection.com",
        "Content-Type": payload.contentType,
        "X-Upload-Token": createUploadToken(payload, secret),
      },
      body: png,
    }),
    env,
  );

  assert.equal(response.status, 400);
  assert.equal(putCalls, 0);
});

test("Worker uploads a validated image to the configured R2 binding", async () => {
  const secret = "local-test-secret";
  const payload = {
    v: 1,
    key: "private/uploads/123e4567-e89b-42d3-a456-426614174000",
    contentType: "image/png",
    size: png.byteLength,
    exp: Math.floor(Date.now() / 1000) + 60,
  };
  let uploadedBytes: ArrayBuffer | undefined;
  let uploadedType: string | undefined;
  const response = await worker.fetch(
    new Request("https://worker.test/upload", {
      method: "PUT",
      headers: {
        Origin: "https://warlockcollection.com",
        "Content-Type": payload.contentType,
        "X-Upload-Token": createUploadToken(payload, secret),
      },
      body: png,
    }),
    {
      UPLOAD_TOKEN_SECRET: secret,
      ALLOWED_ORIGINS: "https://warlockcollection.com",
      WARLOCK_BUCKET: {
        async put(_key: string, value: ArrayBuffer, options: { httpMetadata: { contentType: string } }) {
          uploadedBytes = value;
          uploadedType = options.httpMetadata.contentType;
          return {};
        },
      },
    },
  );

  assert.equal(response.status, 201);
  assert.ok(uploadedBytes);
  assert.deepEqual(new Uint8Array(uploadedBytes), png);
  assert.equal(uploadedType, "image/png");
});

test("Worker rejects request bodies larger than the authorized upload limit", async () => {
  const secret = "local-test-secret";
  const maxBytes = 5 * 1024 * 1024;
  const payload = {
    v: 1,
    key: "private/uploads/123e4567-e89b-42d3-a456-426614174000",
    contentType: "image/png",
    size: maxBytes,
    exp: Math.floor(Date.now() / 1000) + 60,
  };
  let putCalls = 0;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(maxBytes + 1));
      controller.close();
    },
  });
  const response = await worker.fetch(
    new Request("https://worker.test/upload", {
      method: "PUT",
      headers: {
        Origin: "https://warlockcollection.com",
        "Content-Type": payload.contentType,
        "Content-Length": String(maxBytes),
        "X-Upload-Token": createUploadToken(payload, secret),
      },
      body,
      duplex: "half",
    } as RequestInit),
    {
      UPLOAD_TOKEN_SECRET: secret,
      ALLOWED_ORIGINS: "https://warlockcollection.com",
      WARLOCK_BUCKET: {
        async put() {
          putCalls += 1;
          return {};
        },
      },
    },
  );

  assert.equal(response.status, 413);
  assert.equal(putCalls, 0);
});

test("Worker retains exact-origin CORS behavior", async () => {
  const allowedOrigins = [
    "https://warlockcollection.com",
    "https://www.warlockcollection.com",
    "https://warlock-collection-jqdsmo14l-darison-studios.vercel.app",
  ];
  const env = {
    UPLOAD_TOKEN_SECRET: "local-test-secret",
    ALLOWED_ORIGINS: ` ${allowedOrigins.join(" , ")} `,
    WARLOCK_BUCKET: { async put() { return {}; } },
  };

  for (const origin of allowedOrigins) {
    const response = await worker.fetch(
      new Request("https://worker.test/upload", {
        method: "OPTIONS",
        headers: { Origin: origin },
      }),
      env,
    );
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
  }

  const rejected = await worker.fetch(
    new Request("https://worker.test/upload", {
      method: "OPTIONS",
      headers: { Origin: "https://attacker.warlockcollection.com" },
    }),
    env,
  );
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.has("Access-Control-Allow-Origin"), false);
});
