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
    value: ArrayBuffer | ReadableStream<Uint8Array>,
    options: {
      httpMetadata: { contentType: string };
      onlyIf: { etagDoesNotMatch: string };
    },
  ): Promise<unknown | null>;
}

interface Env {
  WARLOCK_BUCKET: R2BucketBinding;
  UPLOAD_TOKEN_SECRET: string;
  ALLOWED_ORIGINS: string;
}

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

function readUint32BigEndian(data: Uint8Array, offset: number): number {
  return (
    data[offset] * 0x1000000 +
    (data[offset + 1] << 16) +
    (data[offset + 2] << 8) +
    data[offset + 3]
  );
}

function readUint32LittleEndian(data: Uint8Array, offset: number): number {
  return (
    data[offset] +
    (data[offset + 1] << 8) +
    (data[offset + 2] << 16) +
    data[offset + 3] * 0x1000000
  );
}

function readInt32LittleEndian(data: Uint8Array, offset: number): number {
  return (
    data[offset] |
    (data[offset + 1] << 8) |
    (data[offset + 2] << 16) |
    (data[offset + 3] << 24)
  );
}

function pngCrc32(data: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let offset = start; offset < end; offset++) {
    crc ^= data[offset];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isJpeg(data: Uint8Array): boolean {
  if (
    data.length < 12 ||
    data[0] !== 0xff ||
    data[1] !== 0xd8 ||
    data[2] !== 0xff ||
    data[data.length - 2] !== 0xff ||
    data[data.length - 1] !== 0xd9
  ) {
    return false;
  }

  let offset = 2;
  let hasFrame = false;

  while (offset < data.length - 2) {
    if (data[offset] !== 0xff) return false;
    while (data[offset] === 0xff) offset++;

    const marker = data[offset++];
    if (marker === 0xda) return hasFrame;
    if (marker === 0xd9) return hasFrame;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (offset + 2 > data.length) return false;

    const segmentLength = (data[offset] << 8) | data[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > data.length) return false;

    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segmentLength < 7) return false;
      const height = (data[offset + 3] << 8) | data[offset + 4];
      const width = (data[offset + 5] << 8) | data[offset + 6];
      if (!width || !height) return false;
      hasFrame = true;
    }

    offset += segmentLength;
  }

  return false;
}

function isPng(data: Uint8Array): boolean {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length < 45 || !signature.every((byte, index) => data[index] === byte)) {
    return false;
  }

  let offset = 8;
  let hasHeader = false;
  let hasImageData = false;

  while (offset + 12 <= data.length) {
    const chunkLength = readUint32BigEndian(data, offset);
    if (chunkLength > data.length - offset - 12) return false;
    if (
      readUint32BigEndian(data, offset + 8 + chunkLength) !==
      pngCrc32(data, offset + 4, offset + 8 + chunkLength)
    ) {
      return false;
    }

    const type = String.fromCharCode(...data.subarray(offset + 4, offset + 8));
    if (!hasHeader) {
      if (type !== "IHDR" || chunkLength !== 13) return false;
      const width = readUint32BigEndian(data, offset + 8);
      const height = readUint32BigEndian(data, offset + 12);
      if (!width || !height) return false;
      hasHeader = true;
    } else if (type === "IHDR") {
      return false;
    }

    if (type === "IDAT") hasImageData = true;
    offset += chunkLength + 12;

    if (type === "IEND") {
      return chunkLength === 0 && offset === data.length && hasImageData;
    }
  }

  return false;
}

function isWebp(data: Uint8Array): boolean {
  if (
    data.length < 30 ||
    String.fromCharCode(...data.subarray(0, 4)) !== "RIFF" ||
    readUint32LittleEndian(data, 4) !== data.length - 8 ||
    String.fromCharCode(...data.subarray(8, 12)) !== "WEBP"
  ) {
    return false;
  }

  const chunkType = String.fromCharCode(...data.subarray(12, 16));
  const chunkLength =
    data[16] | (data[17] << 8) | (data[18] << 16) | (data[19] << 24);
  return (
    ["VP8 ", "VP8L", "VP8X"].includes(chunkType) &&
    chunkLength > 0 &&
    chunkLength <= data.length - 20
  );
}

function isGif(data: Uint8Array): boolean {
  if (
    data.length < 14 ||
    (String.fromCharCode(...data.subarray(0, 6)) !== "GIF87a" &&
      String.fromCharCode(...data.subarray(0, 6)) !== "GIF89a") ||
    (data[6] === 0 && data[7] === 0) ||
    (data[8] === 0 && data[9] === 0)
  ) {
    return false;
  }

  let offset = 13;
  const globalColorTableSize = data[10] & 0x07;
  if ((data[10] & 0x80) !== 0) {
    offset += 3 * (2 ** (globalColorTableSize + 1));
  }

  let hasImage = false;
  while (offset < data.length) {
    const blockType = data[offset++];
    if (blockType === 0x3b) return hasImage && offset === data.length;

    if (blockType === 0x21) {
      if (offset >= data.length) return false;
      offset++;
      const end = skipGifSubBlocks(data, offset);
      if (end === null) return false;
      offset = end;
      continue;
    }

    if (blockType !== 0x2c || offset + 9 > data.length) return false;
    const packed = data[offset + 8];
    offset += 9;
    if ((packed & 0x80) !== 0) {
      offset += 3 * (2 ** ((packed & 0x07) + 1));
    }
    if (offset >= data.length || data[offset] < 2 || data[offset] > 8) return false;
    offset++;
    const imageData = skipGifSubBlocks(data, offset);
    if (imageData === null || imageData === offset) return false;
    offset = imageData;
    hasImage = true;
  }

  return false;
}

function skipGifSubBlocks(data: Uint8Array, start: number): number | null {
  let offset = start;
  let payloadBytes = 0;

  while (offset < data.length) {
    const blockLength = data[offset++];
    if (blockLength === 0) return payloadBytes > 0 ? offset : null;
    if (offset + blockLength > data.length) return null;
    payloadBytes += blockLength;
    offset += blockLength;
  }

  return null;
}

function isBmp(data: Uint8Array): boolean {
  if (
    data.length < 26 ||
    data[0] !== 0x42 ||
    data[1] !== 0x4d ||
    readUint32LittleEndian(data, 2) !== data.length
  ) {
    return false;
  }

  const headerSize = readUint32LittleEndian(data, 14);
  if (headerSize !== 12 && headerSize < 40) return false;
  if (14 + headerSize > data.length) return false;

  const width =
    headerSize === 12
      ? data[18] | (data[19] << 8)
      : readInt32LittleEndian(data, 18);
  const height =
    headerSize === 12
      ? data[20] | (data[21] << 8)
      : readInt32LittleEndian(data, 22);
  const planes =
    headerSize === 12
      ? data[22] | (data[23] << 8)
      : data[26] | (data[27] << 8);
  const bitsPerPixel = data[headerSize === 12 ? 24 : 28] |
    (data[headerSize === 12 ? 25 : 29] << 8);
  const compression = headerSize === 12 ? 0 : readUint32LittleEndian(data, 30);
  const pixelOffset = readUint32LittleEndian(data, 10);
  const absoluteHeight = Math.abs(height);
  const rowBytes = Math.ceil((width * bitsPerPixel) / 32) * 4;
  const pixelBytes = rowBytes * absoluteHeight;

  return (
    width > 0 &&
    absoluteHeight > 0 &&
    planes === 1 &&
    [1, 4, 8, 16, 24, 32].includes(bitsPerPixel) &&
    (compression === 0 || compression === 3) &&
    pixelOffset >= 14 + headerSize &&
    Number.isSafeInteger(pixelBytes) &&
    pixelOffset + pixelBytes <= data.length
  );
}

function isAvif(data: Uint8Array): boolean {
  if (
    data.length < 20 ||
    String.fromCharCode(...data.subarray(4, 8)) !== "ftyp"
  ) {
    return false;
  }

  const boxSize = readUint32BigEndian(data, 0);
  if (boxSize < 16 || boxSize > data.length || boxSize % 4 !== 0) return false;

  const brands = [];
  for (let offset = 8; offset + 4 <= boxSize; offset += 4) {
    brands.push(String.fromCharCode(...data.subarray(offset, offset + 4)));
  }

  return (
    (brands.includes("avif") || brands.includes("avis")) &&
    data.length > boxSize
  );
}

export function detectImageContentType(data: Uint8Array): string | null {
  if (isJpeg(data)) return "image/jpeg";
  if (isPng(data)) return "image/png";
  if (isWebp(data)) return "image/webp";
  if (isGif(data)) return "image/gif";
  if (isAvif(data)) return "image/avif";
  if (isBmp(data)) return "image/bmp";
  return null;
}

async function readBoundedBody(
  body: ReadableStream<Uint8Array>,
  maximumBytes: number,
): Promise<ArrayBuffer | null> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maximumBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const result = new ArrayBuffer(totalBytes);
  const output = new Uint8Array(result);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin");

    const headers = new Headers({
      "Vary": "Origin",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });

    const allowedOrigins = new Set(
      env.ALLOWED_ORIGINS.split(",").map((allowedOrigin) => allowedOrigin.trim()),
    );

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
      const bytes = await readBoundedBody(request.body, MAX_UPLOAD_BYTES);
      if (!bytes) {
        return jsonResponse({ error: "File exceeds the 5 MB upload limit" }, 413, headers);
      }
      if (bytes.byteLength !== payload.size) {
        return jsonResponse({ error: "File size does not match upload authorization" }, 400, headers);
      }
      if (detectImageContentType(new Uint8Array(bytes)) !== payload.contentType) {
        return jsonResponse({ error: "File content does not match the declared image type" }, 400, headers);
      }

      const uploaded = await env.WARLOCK_BUCKET.put(payload.key, bytes, {
        httpMetadata: { contentType: payload.contentType },
        onlyIf: { etagDoesNotMatch: "*" },
      });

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
