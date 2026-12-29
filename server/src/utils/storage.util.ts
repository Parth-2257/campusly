import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from './AppError.js';

export const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
export const LOCAL_PREFIX = 'local:';

export interface UploadPolicy {
  folder: string;
  maxBytes: number;
  allowedMimeTypes: readonly string[];
  allowedExtensions: readonly string[];
  label: string;
}

export const MATERIAL_UPLOAD_POLICY: UploadPolicy = {
  folder: 'materials',
  maxBytes: (Number(process.env.MATERIAL_MAX_FILE_SIZE_MB) || 50) * 1024 * 1024,
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/png',
    'image/jpeg',
    'image/webp',
    'video/mp4',
    'video/webm',
  ],
  allowedExtensions: [
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.txt',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.mp4',
    '.webm',
  ],
  label: 'Course Material',
};

export const ASSIGNMENT_UPLOAD_POLICY: UploadPolicy = {
  folder: 'assignments',
  maxBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
    'image/png',
    'image/jpeg',
    'image/webp',
  ],
  allowedExtensions: [
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.txt',
    '.zip',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
  ],
  label: 'PDF, DOC/DOCX, PPT/PPTX, TXT, ZIP, or image (PNG/JPG/WebP)',
};

export const NOTE_UPLOAD_POLICY: UploadPolicy = {
  folder: 'notes',
  maxBytes: 15 * 1024 * 1024, // 15 MB
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
  ],
  allowedExtensions: [
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
  ],
  label: 'PDF, DOC/DOCX, PPT/PPTX, or image (PNG/JPG/WebP/GIF)',
};

export const DOUBT_IMAGE_POLICY: UploadPolicy = {
  folder: 'doubts',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const CLUB_LOGO_POLICY: UploadPolicy = {
  folder: 'clubs',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const EVENT_BANNER_POLICY: UploadPolicy = {
  folder: 'events',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const LOST_FOUND_IMAGE_POLICY: UploadPolicy = {
  folder: 'lostfound',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const MARKETPLACE_IMAGE_POLICY: UploadPolicy = {
  folder: 'marketplace',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const CANTEEN_IMAGE_POLICY: UploadPolicy = {
  folder: 'canteen',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const SPORTS_IMAGE_POLICY: UploadPolicy = {
  folder: 'sports',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const FEEDBACK_IMAGE_POLICY: UploadPolicy = {
  folder: 'feedback',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const CAMPUS_MAP_IMAGE_POLICY: UploadPolicy = {
  folder: 'campusmap',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const HOSTEL_COMPLAINT_IMAGE_POLICY: UploadPolicy = {
  folder: 'hostelcomplaints',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const MESS_ISSUE_IMAGE_POLICY: UploadPolicy = {
  folder: 'mess',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const COMPANY_LOGO_POLICY: UploadPolicy = {
  folder: 'companies',
  maxBytes: 3 * 1024 * 1024, // 3 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const PLACEMENT_ATTACHMENT_POLICY: UploadPolicy = {
  folder: 'placements',
  maxBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png',
    'image/jpeg',
    'image/webp',
  ],
  allowedExtensions: ['.pdf', '.doc', '.docx', '.png', '.jpg', '.jpeg', '.webp'],
  label: 'PDF, DOC/DOCX, or image (PNG/JPG/WebP)',
};

export const RESUME_PDF_POLICY: UploadPolicy = {
  folder: 'resumes',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['application/pdf'],
  allowedExtensions: ['.pdf'],
  label: 'PDF file',
};

export const CHAT_ATTACHMENT_POLICY: UploadPolicy = {
  folder: 'chat',
  maxBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
  ],
  allowedExtensions: [
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
    '.pdf',
    '.doc',
    '.docx',
    '.txt',
    '.zip',
  ],
  label: 'image (PNG/JPG/WebP/GIF), PDF, DOC/DOCX, TXT, or ZIP',
};

export interface StoredFileMeta {
  url: string;
  name: string;
  mimeType: string;
  size: number;
}

export const FORUM_IMAGE_POLICY: UploadPolicy = {
  folder: 'forum',
  maxBytes: 5 * 1024 * 1024, // 5 MB
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'],
  label: 'image (PNG, JPG, WebP, or GIF)',
};

export const STUDY_GROUP_FILE_POLICY: UploadPolicy = {
  folder: 'studygroups',
  maxBytes: 10 * 1024 * 1024, // 10 MB
  allowedMimeTypes: [
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'application/zip',
    'application/x-zip-compressed',
  ],
  allowedExtensions: [
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.txt',
    '.zip',
  ],
  label: 'image, PDF, DOC/DOCX, PPT/PPTX, TXT, or ZIP',
};

export const PEER_NOTE_UPLOAD_POLICY: UploadPolicy = {
  folder: 'peernotes',
  maxBytes: (Number(process.env.PEER_NOTE_MAX_FILE_SIZE_MB) || 15) * 1024 * 1024,
  allowedMimeTypes: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
  ],
  allowedExtensions: [
    '.pdf',
    '.doc',
    '.docx',
    '.ppt',
    '.pptx',
    '.png',
    '.jpg',
    '.jpeg',
    '.webp',
    '.gif',
  ],
  label: 'PDF, DOC/DOCX, PPT/PPTX, or image (PNG/JPG/WebP/GIF)',
};

export function computeBufferSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function validateFileAgainstPolicy(
  file: { originalname: string; mimetype: string; size: number },
  policy: UploadPolicy,
): { valid: true } | { valid: false; code: string; message: string } {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!policy.allowedExtensions.includes(ext)) {
    return {
      valid: false,
      code: 'INVALID_FILE_TYPE',
      message: `Unsupported file extension "${ext || '(none)'}". Allowed: ${policy.label}.`,
    };
  }

  if (!policy.allowedMimeTypes.includes(file.mimetype)) {
    return {
      valid: false,
      code: 'INVALID_FILE_TYPE',
      message: `Unsupported file type "${file.mimetype}". Allowed: ${policy.label}.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'Uploaded file is empty.',
    };
  }

  if (file.size > policy.maxBytes) {
    const maxMb = Math.round((policy.maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: `File exceeds maximum allowed size of ${maxMb} MB.`,
    };
  }

  return { valid: true };
}

export function sanitizeOriginalName(originalname: string): string {
  const base = path.basename(originalname).replace(/[^\w.\- ()]/g, '_');
  return base.slice(0, 180) || 'file';
}

export function createSingleUploadMiddleware(fieldName: string, policy: UploadPolicy) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: policy.maxBytes, files: 1 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (
        !policy.allowedExtensions.includes(ext) ||
        !policy.allowedMimeTypes.includes(file.mimetype)
      ) {
        cb(
          new AppError(
            `Unsupported file type. Allowed: ${policy.label}.`,
            400,
            'INVALID_FILE_TYPE',
          ),
        );
        return;
      }
      cb(null, true);
    },
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single(fieldName)(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round((policy.maxBytes / (1024 * 1024)) * 10) / 10;
          next(
            new AppError(
              `File exceeds maximum allowed size of ${maxMb} MB.`,
              400,
              'FILE_TOO_LARGE',
            ),
          );
          return;
        }
        next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
        return;
      }
      next(err);
    });
  };
}

export function createMultiUploadMiddleware(
  fieldName: string,
  policy: UploadPolicy,
  maxFiles: number,
) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: policy.maxBytes, files: maxFiles },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (
        !policy.allowedExtensions.includes(ext) ||
        !policy.allowedMimeTypes.includes(file.mimetype)
      ) {
        cb(
          new AppError(
            `Unsupported file type. Allowed: ${policy.label}.`,
            400,
            'INVALID_FILE_TYPE',
          ),
        );
        return;
      }
      cb(null, true);
    },
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    upload.array(fieldName, maxFiles)(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          const maxMb = Math.round((policy.maxBytes / (1024 * 1024)) * 10) / 10;
          next(
            new AppError(
              `File exceeds maximum allowed size of ${maxMb} MB.`,
              400,
              'FILE_TOO_LARGE',
            ),
          );
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          next(
            new AppError(
              `Maximum ${maxFiles} files allowed for "${fieldName}".`,
              400,
              'TOO_MANY_FILES',
            ),
          );
          return;
        }
        next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
        return;
      }
      next(err);
    });
  };
}

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
  );
}

async function uploadToCloudinary(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
  folder: string,
): Promise<string> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;
  const apiSecret = process.env.CLOUDINARY_API_SECRET!;
  const timestamp = Math.floor(Date.now() / 1000);
  const fullFolder = `campusly/${folder}`;

  const signaturePayload = `folder=${fullFolder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', fullFolder);
  form.append('signature', signature);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    throw new AppError('Failed to upload file to cloud storage', 502, 'UPLOAD_FAILED');
  }

  const data = (await response.json()) as { secure_url?: string };
  if (!data.secure_url) {
    throw new AppError('Cloud storage did not return a file URL', 502, 'UPLOAD_FAILED');
  }
  return data.secure_url;
}

export async function persistUploadedFile(
  file: Express.Multer.File,
  policy: UploadPolicy,
): Promise<StoredFileMeta> {
  const check = validateFileAgainstPolicy(file, policy);
  if (!check.valid) {
    throw new AppError(check.message, 400, check.code);
  }

  const cleanName = sanitizeOriginalName(file.originalname);

  if (isCloudinaryConfigured()) {
    const secureUrl = await uploadToCloudinary(
      file.buffer,
      cleanName,
      file.mimetype,
      policy.folder,
    );
    return {
      url: secureUrl,
      name: cleanName,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  const ext = path.extname(cleanName).toLowerCase();
  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetDir = path.join(UPLOADS_ROOT, policy.folder);
  await fs.mkdir(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, storedName);
  await fs.writeFile(targetPath, file.buffer);

  return {
    url: `${LOCAL_PREFIX}${policy.folder}/${storedName}`,
    name: cleanName,
    mimeType: file.mimetype,
    size: file.size,
  };
}

export function resolveSafeLocalPath(fileUrl: string): string | null {
  if (!fileUrl.startsWith(LOCAL_PREFIX)) return null;
  const relativeKey = fileUrl.slice(LOCAL_PREFIX.length);
  if (!relativeKey || relativeKey.includes('\0')) return null;

  const resolved = path.resolve(UPLOADS_ROOT, relativeKey);
  const rootWithSep = `${UPLOADS_ROOT}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new AppError('Invalid file path', 400, 'INVALID_FILE_PATH');
  }
  return resolved;
}

export async function removeStoredFile(fileUrl: string | null | undefined): Promise<void> {
  if (!fileUrl) return;
  const localPath = resolveSafeLocalPath(fileUrl);
  if (!localPath) return;
  try {
    await fs.unlink(localPath);
  } catch {
    // File may already be missing on local disk; ignore cleanup errors.
  }
}

export async function sendStoredFile(
  res: Response,
  options: { url: string; name: string; mimeType: string; inline?: boolean },
): Promise<void> {
  const localPath = resolveSafeLocalPath(options.url);
  if (localPath) {
    try {
      await fs.access(localPath);
    } catch {
      throw new AppError('Stored file not found on server', 404, 'FILE_NOT_FOUND');
    }

    const safeName = sanitizeOriginalName(options.name).replace(/"/g, '');
    res.setHeader('Content-Type', options.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${options.inline ? 'inline' : 'attachment'}; filename="${safeName}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(localPath);
    return;
  }

  if (options.url.startsWith('https://') || options.url.startsWith('http://')) {
    res.redirect(302, options.url);
    return;
  }

  throw new AppError('Invalid stored file URL', 404, 'FILE_NOT_FOUND');
}
