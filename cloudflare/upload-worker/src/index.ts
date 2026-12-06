const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
]);

interface UploadPayload {
  v: number;
  key: string;
  contentType: string;
  size: number;
  exp: number;
}

interface R2BucketBinding {
  put(
    key: string,
    value: ReadableStream<Uint8Array>,
    options: {
      httpMetadata: { contentType: string };
      onlyIf: { etagDoesNotMatch: string };
    },
  ): Promise<unknown | null>;
}

interface Env {
  WARLOCK_BUCKET: R2BucketBinding;
  UPLOAD_TOKEN_SECRET: string;
  ALLOWED_HOST: string;
}

interface FixedLengthStreamInstance {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
}

declare const FixedLengthStream: {
  new (length: number): FixedLengthStreamInstance;
};

function jsonResponse(
  data: Record<string, unknown>,
  status: number,
  headers: Headers,
): Response {
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(data), { status, headers });
}

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

async function verifyUploadToken(
  token: string,
  secret: string,
): Promise<UploadPayload | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [encodedPayload, encodedSignature] = parts;

    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );

    const signatureBytes = decodeBase64Url(encodedSignature);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);

    const validSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBuffer,
      new TextEncoder().encode(encodedPayload),
    );

    if (!validSignature) return null;

    const payload = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(encodedPayload)),
    ) as UploadPayload;

    const now = Math.floor(Date.now() / 1000);

    if (
      payload.v !== 1 ||
      typeof payload.key !== "string" ||
      !/^private\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(payload.key) ||
      typeof payload.contentType !== "string" ||
      !ALLOWED_IMAGE_TYPES.has(payload.contentType) ||
      !Number.isSafeInteger(payload.size) ||
      payload.size <= 0 ||
      payload.size > MAX_UPLOAD_BYTES ||
      !Number.isSafeInteger(payload.exp) ||
      payload.exp <= now ||
      payload.exp > now + 180
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");

    const headers = new Headers({
      "Vary": "Origin",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    const productionHost = env.ALLOWED_HOST.startsWith("www.")
      ? env.ALLOWED_HOST.slice(4)
      : env.ALLOWED_HOST;
    const allowedOrigins = new Set([
      "https://" + productionHost,
      "https://www." + productionHost,
    ]);

    if (!origin || !allowedOrigins.has(origin)) {
      return jsonResponse({ error: "Origin not allowed" }, 403, headers);
    }

    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "PUT, OPTIONS");
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, X-Upload-Token",
    );
    headers.set("Access-Control-Max-Age", "600");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "PUT") {
      headers.set("Allow", "PUT, OPTIONS");
      return jsonResponse({ error: "Method not allowed" }, 405, headers);
    }

    if (new URL(request.url).pathname !== "/upload") {
      return jsonResponse({ error: "Not found" }, 404, headers);
    }

    if (!env.UPLOAD_TOKEN_SECRET) {
      return jsonResponse(
        { error: "Upload service is not configured" },
        503,
        headers,
      );
    }

    const contentType = request.headers.get("Content-Type") ?? "";
    const token = request.headers.get("X-Upload-Token");

    if (!token || !ALLOWED_IMAGE_TYPES.has(contentType)) {
      return jsonResponse(
        { error: "A valid upload token and image content type are required" },
        400,
        headers,
      );
    }

    const payload = await verifyUploadToken(token, env.UPLOAD_TOKEN_SECRET);

    if (!payload) {
      return jsonResponse(
        { error: "Invalid or expired upload token" },
        403,
        headers,
      );
    }

    if (contentType !== payload.contentType) {
      return jsonResponse(
        { error: "Content type does not match upload authorization" },
        400,
        headers,
      );
    }

    const contentLength = request.headers.get("Content-Length");

    if (
      contentLength !== null &&
      (!/^\d+$/.test(contentLength) ||
        Number(contentLength) !== payload.size)
    ) {
      return jsonResponse(
        { error: "File size does not match upload authorization" },
        400,
        headers,
      );
    }

    if (!request.body) {
      return jsonResponse({ error: "Upload body is missing" }, 400, headers);
    }

    try {
      const fixedLength = new FixedLengthStream(payload.size);

      const [uploaded] = await Promise.all([
        env.WARLOCK_BUCKET.put(payload.key, fixedLength.readable, {
          httpMetadata: { contentType: payload.contentType },
          onlyIf: { etagDoesNotMatch: "*" },
        }),
        request.body.pipeTo(fixedLength.writable),
      ]);

      if (!uploaded) {
        return jsonResponse(
          { error: "This upload authorization has already been used" },
          409,
          headers,
        );
      }

      return jsonResponse(
        {
          success: true,
          objectPath: `/objects/uploads/${payload.key.split("/").pop()}`,
        },
        201,
        headers,
      );
    } catch {
      return jsonResponse({ error: "Image upload failed" }, 500, headers);
    }
  },
};
