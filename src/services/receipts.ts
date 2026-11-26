/**
 * Receipt storage on Cloudinary. Files are uploaded with delivery type "authenticated", so they have
 * no public URL: the only way to view one is a signed URL that /api/receipts/[id] hands out after an
 * access check. Server-only (uses the API secret).
 */
import { createHash } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '@/lib/env';
import { MAX_RECEIPT_BYTES } from '@/lib/expense-constants';
import { HttpError } from '@/lib/http-error';
import { sniffMime } from '@/lib/receipt-utils';

export interface ReceiptFile {
  buffer: Buffer;
  hash: string; // SHA-256, used for duplicate detection
  mime: string;
  bytes: number;
}

let configured = false;

function configure() {
  const e = env();
  if (!e.CLOUDINARY_CLOUD_NAME || !e.CLOUDINARY_API_KEY || !e.CLOUDINARY_API_SECRET) {
    throw new HttpError(503, 'Receipt storage is not configured yet. Ask the core team.');
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: e.CLOUDINARY_CLOUD_NAME,
      api_key: e.CLOUDINARY_API_KEY,
      api_secret: e.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
}

/** Validates size and real file type (by magic bytes), then hashes the content. */
export async function readReceipt(file: File): Promise<ReceiptFile> {
  if (file.size > MAX_RECEIPT_BYTES) throw new HttpError(400, 'The receipt is larger than 4 MB');
  const buffer = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buffer);
  if (!mime) throw new HttpError(400, 'Receipts must be a JPG, PNG, WebP or PDF file');
  return { buffer, hash: createHash('sha256').update(buffer).digest('hex'), mime, bytes: buffer.length };
}

export async function uploadReceipt(r: ReceiptFile): Promise<{ publicId: string; url: string }> {
  configure();
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          folder: 'clubsync/receipts',
          type: 'authenticated',
          resource_type: 'auto',
          unique_filename: true,
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            console.error('Cloudinary upload failed', error);
            reject(new HttpError(502, 'Receipt upload failed. Please try again.'));
          } else {
            resolve({ publicId: result.public_id, url: result.secure_url });
          }
        },
      )
      .end(r.buffer);
  });
}

export async function deleteReceipt(publicId: string): Promise<void> {
  configure();
  await cloudinary.uploader.destroy(publicId, { type: 'authenticated', resource_type: 'image' });
}

export function signedReceiptUrl(publicId: string, format?: string): string {
  configure();
  return cloudinary.url(publicId, {
    type: 'authenticated',
    sign_url: true,
    resource_type: 'image',
    secure: true,
    ...(format ? { format } : {}),
  });
}
