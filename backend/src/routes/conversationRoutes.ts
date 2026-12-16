import { Router } from 'express';
import {
  getConversations,
  searchConversationsAndMessages,
  createConversation,
  getConversationById,
  updateConversation,
  deleteConversation,
  exportConversation,
} from '../controllers/conversationController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

router.get('/', getConversations);
router.get('/search/query', searchConversationsAndMessages);
router.post('/', createConversation);
router.get('/:id', getConversationById);

router.patch('/:id', updateConversation);
router.delete('/:id', deleteConversation);
router.get('/:id/export', exportConversation);

export default router;
