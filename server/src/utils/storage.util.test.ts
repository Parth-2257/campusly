import { afterEach, describe, expect, it } from 'vitest';
import {
  LOCAL_PREFIX,
  resolveSafeLocalPath,
  resolveSafeS3Key,
  resolveStorageDriverName,
  S3_PREFIX,
} from './storage.util.js';

describe('storage utility driver selection and path safety', () => {
  const prevEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it('selects local driver by default and respects STORAGE_DRIVER override', () => {
    delete process.env.STORAGE_DRIVER;
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    expect(resolveStorageDriverName()).toBe('local');

    process.env.STORAGE_DRIVER = 's3';
    expect(resolveStorageDriverName()).toBe('s3');

    process.env.STORAGE_DRIVER = 'cloudinary';
    expect(resolveStorageDriverName()).toBe('cloudinary');
  });

  it('prevents directory traversal on local and s3 keys', () => {
    expect(resolveSafeLocalPath(`${LOCAL_PREFIX}notes/abc.pdf`)).toContain('notes');
    expect(() => resolveSafeLocalPath(`${LOCAL_PREFIX}../../etc/passwd`)).toThrow(
      /Invalid file path/,
    );

    expect(resolveSafeS3Key(`${S3_PREFIX}notes/abc.pdf`)).toBe('notes/abc.pdf');
    expect(() => resolveSafeS3Key(`${S3_PREFIX}../secret`)).toThrow(/Invalid S3 object key/);
  });
});
