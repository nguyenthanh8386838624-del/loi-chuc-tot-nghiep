import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { config, ensureStorageDirectories, isPathInside } from './config.ts';

export const MAX_IMAGES_PER_WISH = 5;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_SHARP_FORMATS = new Set(['jpeg', 'png', 'webp']);

export interface ProcessedImage {
  originalFilename: string;
  storagePath: string; // relative to UPLOADS_DIR
  thumbnailPath: string; // relative to UPLOADS_DIR
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileSize: number;
}

export const uploadWishImagesMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: MAX_IMAGES_PER_WISH,
    fileSize: MAX_IMAGE_SIZE_BYTES,
    fieldSize: 64 * 1024,
  },
});

export const uploadRestoreZipMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fileSize: 250 * 1024 * 1024, // 250 MB max restore archive
  },
});

function sanitizeOriginalFilename(name: string): string {
  const base = path.basename(name || 'photo.jpg').replace(/[^\p{L}\p{N}._-]+/gu, '_');
  return base.slice(0, 120) || 'photo.jpg';
}

export async function processAndSaveImages(files: Express.Multer.File[]): Promise<ProcessedImage[]> {
  ensureStorageDirectories();
  const saved: ProcessedImage[] = [];

  try {
    for (const file of files) {
      if (!file.buffer || file.buffer.length === 0) {
        throw new Error('File ảnh rỗng.');
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        throw new Error(`Ảnh "${file.originalname}" vượt quá giới hạn 5 MB.`);
      }

      const instance = sharp(file.buffer, { failOn: 'error', limitInputPixels: 100_000_000 });
      const meta = await instance.metadata();

      if (!meta.format || !ALLOWED_SHARP_FORMATS.has(meta.format)) {
        throw new Error(
          `Ảnh "${file.originalname}" không đúng định dạng cho phép (chỉ chấp nhận JPEG, PNG, WebP).`
        );
      }

      if (!meta.width || !meta.height || meta.width > 12000 || meta.height > 12000) {
        throw new Error(`Kích thước ảnh "${file.originalname}" không hợp lệ.`);
      }

      const id = crypto.randomUUID();
      let ext: string;
      let mimeType: 'image/jpeg' | 'image/png' | 'image/webp';

      // Auto-orient according to EXIF before stripping ALL EXIF/IPTC/XMP metadata
      const basePipeline = sharp(file.buffer, { failOn: 'error' })
        .rotate()
        .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true });

      let outputBuffer: Buffer;
      if (meta.format === 'png') {
        ext = 'png';
        mimeType = 'image/png';
        outputBuffer = await basePipeline.png({ compressionLevel: 8 }).toBuffer();
      } else if (meta.format === 'webp') {
        ext = 'webp';
        mimeType = 'image/webp';
        outputBuffer = await basePipeline.webp({ quality: 88 }).toBuffer();
      } else {
        ext = 'jpg';
        mimeType = 'image/jpeg';
        outputBuffer = await basePipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      }

      const originalRelPath = path.join('originals', `${id}.${ext}`);
      const thumbRelPath = path.join('thumbs', `${id}.webp`);
      const originalAbsPath = path.join(config.uploadsDir, originalRelPath);
      const thumbAbsPath = path.join(config.uploadsDir, thumbRelPath);

      if (!isPathInside(config.originalsDir, originalAbsPath) || !isPathInside(config.thumbsDir, thumbAbsPath)) {
        throw new Error('Đường dẫn lưu trữ ảnh không hợp lệ.');
      }

      const thumbBuffer = await sharp(outputBuffer)
        .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();

      fs.writeFileSync(originalAbsPath, outputBuffer);
      fs.writeFileSync(thumbAbsPath, thumbBuffer);

      saved.push({
        originalFilename: sanitizeOriginalFilename(file.originalname),
        storagePath: originalRelPath.replace(/\\/g, '/'),
        thumbnailPath: thumbRelPath.replace(/\\/g, '/'),
        mimeType,
        fileSize: outputBuffer.length,
      });
    }

    return saved;
  } catch (err) {
    cleanupSavedImages(saved);
    throw err;
  }
}

export function cleanupSavedImages(images: Array<{ storagePath: string; thumbnailPath: string }>): void {
  for (const img of images) {
    for (const rel of [img.storagePath, img.thumbnailPath]) {
      if (!rel) continue;
      const target = path.resolve(config.uploadsDir, rel);
      if (isPathInside(config.uploadsDir, target) && fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }
}

export function resolveSafeUploadPath(relPath: string): string | null {
  const resolved = path.resolve(config.uploadsDir, relPath);
  if (!isPathInside(config.uploadsDir, resolved)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}
