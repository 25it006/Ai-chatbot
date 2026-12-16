import { Router } from 'express';
import {
  streamMessage,
  updateMessageFeedback,
  deleteMessage,
} from '../controllers/chatController.js';
import { authenticate } from '../middleware/auth.js';
import { chatLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(authenticate);

router.post('/stream', chatLimiter, streamMessage);
router.patch('/messages/:id/feedback', updateMessageFeedback);
router.delete('/messages/:id', deleteMessage);

export default router;
