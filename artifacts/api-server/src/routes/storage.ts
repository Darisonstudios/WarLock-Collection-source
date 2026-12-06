import { Readable } from 'stream';
import { createHmac, randomUUID } from 'crypto';
import { Router, type IRouter, type Request, type Response } from 'express';
import {
  ObjectNotFoundError,
  ObjectStorageService,
} from '../lib/objectStorage';

const router: IRouter = Router();
const objectStorageService = new ObjectStorageService();

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);

/**
 * POST /storage/uploads/authorize
 *
 * Only authenticated administrators can request a short-lived upload token.
 * The Worker validates the token and streams the image into the private R2 bucket.
 */
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const UPLOAD_TOKEN_TTL_SECONDS = 120;

router.post(
  '/storage/uploads/authorize',
  async (req: Request, res: Response) => {
    if (!req.session?.adminId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { name, size, contentType } = req.body ?? {};

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size > MAX_UPLOAD_BYTES ||
      !ALLOWED_IMAGE_TYPES.has(contentType)
    ) {
      res.status(400).json({
        error: 'A valid filename, image type, and file size up to 5 MB are required',
      });
      return;
    }

    const secret = process.env.UPLOAD_TOKEN_SECRET;
    const workerUrl = process.env.UPLOAD_WORKER_URL;

    if (!secret || !workerUrl) {
      req.log.error('Upload authorization configuration is incomplete');
      res.status(503).json({ error: 'Image uploads are not configured' });
      return;
    }

    try {
      const privateDir = objectStorageService.getPrivateObjectDir();
      const pathParts = privateDir.split('/').filter(Boolean);
      const bucketName = pathParts.shift();
      const privatePrefix = pathParts.join('/');

      if (
        !bucketName ||
        bucketName !== process.env.R2_BUCKET_NAME ||
        !privatePrefix
      ) {
        throw new Error('Private object storage configuration is invalid');
      }

      const objectId = randomUUID();
      const objectKey = `${privatePrefix}/uploads/${objectId}`;

      const payload = {
        v: 1,
        key: objectKey,
        contentType,
        size,
        exp: Math.floor(Date.now() / 1000) + UPLOAD_TOKEN_TTL_SECONDS,
      };

      const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
      const signature = createHmac('sha256', secret)
        .update(encodedPayload)
        .digest('base64url');

      res.json({
        uploadToken: `${encodedPayload}.${signature}`,
        uploadUrl: `${workerUrl.replace(/\/+$/, '')}/upload`,
        objectPath: `/objects/uploads/${objectId}`,
      });
    } catch (error) {
      req.log.error({ err: error }, 'Error authorizing image upload');
      res.status(500).json({ error: 'Failed to authorize image upload' });
    }
  },
);

/**
 * GET /storage/public-objects/*
 *
 * Serve assets configured in PUBLIC_OBJECT_SEARCH_PATHS.
 */
router.get(
  '/storage/public-objects/*filePath',
  async (req: Request, res: Response) => {
    try {
      const raw = req.params.filePath;
      const filePath = Array.isArray(raw) ? raw.join('/') : raw;
      const file = await objectStorageService.searchPublicObject(filePath);

      if (!file) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const response = await objectStorageService.downloadObject(file);
      res.status(response.status);
      response.headers.forEach((value, key) => res.setHeader(key, value));

      if (response.body) {
        const nodeStream = Readable.fromWeb(
          response.body as ReadableStream<Uint8Array>,
        );
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      req.log.error({ err: error }, 'Error serving public object');
      res.status(500).json({ error: 'Failed to serve public object' });
    }
  },
);

/**
 * GET /storage/objects/*
 *
 * All uploaded assets are publicly readable through this application route.
 * Upload URL creation remains restricted to authenticated administrators.
 */
router.get('/storage/objects/*path', async (req: Request, res: Response) => {
  try {
    const raw = req.params.path;
    const wildcardPath = Array.isArray(raw) ? raw.join('/') : raw;
    const objectPath = `/objects/${wildcardPath}`;

    const objectFile =
      await objectStorageService.getObjectEntityFile(objectPath);

    const response = await objectStorageService.downloadObject(objectFile);
    res.status(response.status);
    response.headers.forEach((value, key) => res.setHeader(key, value));

    if (response.body) {
      const nodeStream = Readable.fromWeb(
        response.body as ReadableStream<Uint8Array>,
      );
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    if (error instanceof ObjectNotFoundError) {
      req.log.warn({ err: error }, 'Object not found');
      res.status(404).json({ error: 'Object not found' });
      return;
    }

    req.log.error({ err: error }, 'Error serving object');
    res.status(500).json({ error: 'Failed to serve object' });
  }
});

export default router;
