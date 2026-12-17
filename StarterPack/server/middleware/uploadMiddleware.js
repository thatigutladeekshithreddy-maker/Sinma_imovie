import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Shared disk storage in server/uploads with unique filenames
const createDiskStorage = (fallbackPrefix) =>
  multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, path.join(__dirname, '..', 'uploads'));
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeName = file.originalname
        .replace(ext, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      cb(null, `${safeName || fallbackPrefix}-${Date.now()}${ext}`);
    }
  });

// Accept only standard web image formats
const posterFileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp|gif/;
  const extMatch = allowed.test(path.extname(file.originalname).toLowerCase());
  const mimeMatch = allowed.test(file.mimetype);

  if (extMatch && mimeMatch) {
    cb(null, true);
  } else {
    const err = new Error('Unsupported file type. Only JPEG, JPG, PNG, WEBP, and GIF images are allowed.');
    err.statusCode = 400;
    err.code = 'INVALID_FILE_TYPE';
    cb(err, false);
  }
};

// Accept only MP4 and WebM trailer videos
const videoFileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const extMatch = ext === '.mp4' || ext === '.webm';
  const mimeMatch = file.mimetype === 'video/mp4' || file.mimetype === 'video/webm';

  if (extMatch && mimeMatch) {
    cb(null, true);
  } else {
    const err = new Error('Unsupported video type. Only MP4 and WebM video files are allowed.');
    err.statusCode = 400;
    err.code = 'INVALID_FILE_TYPE';
    cb(err, false);
  }
};

export const uploadPoster = multer({
  storage: createDiskStorage('poster'),
  fileFilter: posterFileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB limit
});

export const uploadVideo = multer({
  storage: createDiskStorage('trailer'),
  fileFilter: videoFileFilter,
  limits: { fileSize: 100 * 1024 * 1024 } // 100 MB limit
});
