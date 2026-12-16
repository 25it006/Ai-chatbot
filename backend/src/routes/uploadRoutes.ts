import { Router } from 'express';
import { handleFileUpload, uploadMiddleware } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

// Secure file upload endpoint
router.post('/', authenticate, uploadMiddleware.single('file'), handleFileUpload);

export default router;
