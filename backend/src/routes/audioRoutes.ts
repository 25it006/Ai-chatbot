import { Router } from 'express';
import { transcribeAudio } from '../controllers/audioController.js';
import { uploadMiddleware } from '../controllers/uploadController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/transcribe', authenticate, uploadMiddleware.single('audio'), transcribeAudio);

export default router;
