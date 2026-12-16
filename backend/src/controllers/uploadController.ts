import { Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { parseDocumentFile } from '../services/documentParser.js';

// Ensure uploads folder exists
const uploadDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, unique);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (_req, file, cb) => {
    // Allowed MIME types
    const allowed = [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/csv',
      'text/plain',
      'text/markdown',
      'audio/mpeg',
      'audio/wav',
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
    ];

    if (allowed.includes(file.mimetype) || file.originalname.match(/\.(pdf|docx|csv|txt|md|png|jpe?g|webp|mp3|wav|webm|m4a)$/i)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not supported.`));
    }
  },
});

export async function handleFileUpload(req: Request, res: Response): Promise<void> {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No file uploaded.' });
      return;
    }

    const fileUrl = `/uploads/${file.filename}`;
    const parsed = await parseDocumentFile(file.path, file.mimetype, file.originalname);

    res.json({
      file_name: file.originalname,
      file_url: fileUrl,
      file_type: file.mimetype,
      file_size: file.size,
      extracted_text: parsed.text,
    });
  } catch (err: any) {
    console.error('[Upload] Error:', err);
    res.status(500).json({ error: err.message || 'File upload failed.' });
  }
}
