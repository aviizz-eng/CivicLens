import multer from 'multer';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (protects Supabase free-tier 1 GB quota)

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Verifies actual file magic bytes so renamed non-image files cannot bypass
 * browser-supplied Content-Type headers.
 */
export function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: MIME_TO_EXT['image/jpeg'] };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: MIME_TO_EXT['image/png'] };
  }

  // WebP: "RIFF" .... "WEBP"
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { mimeType: 'image/webp', extension: MIME_TO_EXT['image/webp'] };
  }

  return null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      const err = new Error('Only JPEG, PNG, and WebP images are allowed.');
      err.statusCode = 400;
      err.code = 'INVALID_FILE_TYPE';
      return cb(err);
    }
    return cb(null, true);
  },
});

export function uploadIssuePhoto(req, res, next) {
  upload.single('photo')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            error: {
              code: 'FILE_TOO_LARGE',
              message: 'Image exceeds the 5 MB upload limit.',
            },
          });
        }
        return res.status(400).json({
          error: {
            code: 'UPLOAD_ERROR',
            message: err.message,
          },
        });
      }
      return next(err);
    }

    if (!req.file) {
      return res.status(400).json({
        error: {
          code: 'MISSING_PHOTO',
          message: 'Please attach an issue photo (JPEG, PNG, or WebP, max 5 MB).',
        },
      });
    }

    const detected = detectImageFormat(req.file.buffer);
    if (!detected) {
      return res.status(400).json({
        error: {
          code: 'INVALID_IMAGE_SIGNATURE',
          message: 'Uploaded file content is not a valid JPEG, PNG, or WebP image.',
        },
      });
    }

    req.detectedImage = detected;
    return next();
  });
}
