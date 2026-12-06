import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function createR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'Missing Cloudflare R2 credentials. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.',
    );
  }

  return new S3Client({
    region: 'auto',
    endpoint: "https://" + accountId + ".r2.cloudflarestorage.com",
    credentials: { accessKeyId, secretAccessKey },
  });
}

export const objectStorageClient = createR2Client();

export interface StorageFile {
  client: S3Client;
  bucketName: string;
  key: string;
}

export class ObjectNotFoundError extends Error {
  constructor() {
    super('Object not found');
    this.name = 'ObjectNotFoundError';
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

async function r2ObjectExists(objectRef: StorageFile): Promise<boolean> {
  try {
    await objectRef.client.send(
      new HeadObjectCommand({
        Bucket: objectRef.bucketName,
        Key: objectRef.key,
      }),
    );
    return true;
  } catch (err: unknown) {
    const error = err as {
      name?: string;
      $metadata?: { httpStatusCode?: number };
    };

    if (
      error.name === 'NotFound' ||
      error.name === 'NoSuchKey' ||
      error.$metadata?.httpStatusCode === 404
    ) {
      return false;
    }

    throw err;
  }
}

export class ObjectStorageService {
  constructor(private readonly client: S3Client = objectStorageClient) {}

  getPublicObjectSearchPaths(): string[] {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || '';
    const paths = Array.from(
      new Set(
        pathsStr
          .split(',')
          .map((path) => path.trim())
          .filter((path) => path.length > 0),
      ),
    );

    if (paths.length === 0) {
      throw new Error(
        'PUBLIC_OBJECT_SEARCH_PATHS not set. Set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated /bucket/prefix paths).',
      );
    }

    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || '';

    if (!dir) {
      throw new Error(
        'PRIVATE_OBJECT_DIR not set. Set PRIVATE_OBJECT_DIR env var (/bucket/prefix).',
      );
    }

    return dir;
  }

  async searchPublicObject(filePath: string): Promise<StorageFile | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath.replace(/\/+$/, '')}/${filePath.replace(/^\/+/, '')}`;
      const { bucketName, objectName } = parseObjectPath(fullPath);

      const ref: StorageFile = {
        client: this.client,
        bucketName,
        key: objectName,
      };

      if (await r2ObjectExists(ref)) {
        return ref;
      }
    }

    return null;
  }

  async downloadObject(
    file: StorageFile,
    cacheTtlSec: number = 3600,
  ): Promise<Response> {
    const obj = await this.client.send(
      new GetObjectCommand({
        Bucket: file.bucketName,
        Key: file.key,
      }),
    );

    if (!obj.Body) {
      throw new ObjectNotFoundError();
    }

    const headers: Record<string, string> = {
      'Content-Type': obj.ContentType || 'application/octet-stream',
      'Cache-Control': `public, max-age=${cacheTtlSec}`,
      'X-Content-Type-Options': 'nosniff',
    };

    if (typeof obj.ContentLength === 'number') {
      headers['Content-Length'] = String(obj.ContentLength);
    }

    const body = obj.Body as {
      transformToWebStream?: () => ReadableStream;
    };

    const webStream =
      typeof body.transformToWebStream === 'function'
        ? body.transformToWebStream()
        : (Readable.toWeb(obj.Body as Readable) as ReadableStream);

    return new Response(webStream, { headers });
  }

  async getObjectEntityUploadURL(contentType: string): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    const objectId = randomUUID();
    const fullPath = `${privateObjectDir.replace(/\/+$/, '')}/uploads/${objectId}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);

    return signObjectURL({
      client: this.client,
      bucketName,
      objectName,
      contentType,
      ttlSec: 900,
    });
  }

  async getObjectEntityFile(objectPath: string): Promise<StorageFile> {
    if (!objectPath.startsWith('/objects/')) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split('/');

    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entitySegments = parts.slice(1);

    // Only uploaded product assets may be served publicly.
    // Other objects under PRIVATE_OBJECT_DIR remain private.
    if (
      entitySegments[0] !== 'uploads' ||
      entitySegments.length < 2 ||
      entitySegments.some(
        (segment) =>
          !segment ||
          segment === '.' ||
          segment === '..' ||
          segment.includes('\\'),
      )
    ) {
      throw new ObjectNotFoundError();
    }

    const entityId = entitySegments.join('/');
    let entityDir = this.getPrivateObjectDir();

    if (!entityDir.endsWith('/')) {
      entityDir = `${entityDir}/`;
    }

    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);

    const ref: StorageFile = {
      client: this.client,
      bucketName,
      key: objectName,
    };

    if (!(await r2ObjectExists(ref))) {
      throw new ObjectNotFoundError();
    }

    return ref;
  }

  normalizeObjectEntityPath(rawPath: string): string {
    let normalizedRaw = rawPath;

    if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
      normalizedRaw = new URL(rawPath).pathname;
    }

    let objectEntityDir = this.getPrivateObjectDir();

    if (!objectEntityDir.endsWith('/')) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (normalizedRaw.startsWith(objectEntityDir)) {
      const entityId = normalizedRaw.slice(objectEntityDir.length);
      return `/objects/${entityId}`;
    }

    return rawPath;
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }

  const pathParts = path.split('/');

  if (pathParts.length < 3) {
    throw new Error('Invalid path: must contain at least a bucket name');
  }

  return {
    bucketName: pathParts[1],
    objectName: pathParts.slice(2).join('/'),
  };
}

async function signObjectURL({
  client,
  bucketName,
  objectName,
  contentType,
  ttlSec,
}: {
  client: S3Client;
  bucketName: string;
  objectName: string;
  contentType: string;
  ttlSec: number;
}): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: objectName,
    ContentType: contentType,
  });

  return getSignedUrl(client, command, { expiresIn: ttlSec });
}
