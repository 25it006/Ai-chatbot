import { Response } from 'express';
import { db } from '../db/index.js';
import { getAIProvider } from '../adapters/ai/factory.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import type { Citation, Attachment } from '../types/index.js';

export async function streamMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const {
      conversationId,
      content,
      model = 'gpt-4o',
      attachments = [],
      toolsEnabled = true,
      customApiKey,
    } = req.body;

    if (!conversationId) {
      res.status(400).json({ error: 'conversationId is required.' });
      return;
    }

    if (!content && (!attachments || attachments.length === 0)) {
      res.status(400).json({ error: 'Message content or attachment is required.' });
      return;
    }

    // Verify conversation belongs to user
    const conv = await db.getConversationById(conversationId, req.user.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    // 1. Save User Message
    const userMessage = await db.createMessage({
      conversation_id: conversationId,
      role: 'user',
      content: content || '',
      attachments: attachments as Attachment[],
      citations: [],
    });

    // Auto-generate conversation title from first user message if 'New Chat'
    if (conv.title === 'New Chat' || conv.title === 'New Conversation') {
      const cleanTitle = (content || attachments[0]?.file_name || 'Chat')
        .slice(0, 32)
        .trim();
      await db.updateConversation(conversationId, req.user.id, { title: cleanTitle });
    }

    // 2. Fetch recent conversation history
    const pastMessages = await db.getMessagesByConversationId(conversationId);

    // 3. Setup SSE Headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    // Helper to send SSE event
    const sendEvent = (event: string, data: any) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Send user message confirmation
    sendEvent('user_message', userMessage);

    const provider = getAIProvider(model, customApiKey);
    const collectedCitations: Citation[] = [];
    let completeText = '';

    try {
      await provider.streamChat({
        model,
        messages: pastMessages.map(m => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments,
        })),
        toolsEnabled: Boolean(toolsEnabled),
        customApiKey,
        onToken: async (token: string) => {
          completeText += token;
          sendEvent('token', { token });
        },
        onToolStart: async (toolName: string, query: string) => {
          sendEvent('tool_start', { toolName, query });
        },
        onCitation: async (citation: Citation) => {
          collectedCitations.push(citation);
          sendEvent('citation', citation);
        },
      });

      // 4. Save Assistant Message to DB
      const assistantMessage = await db.createMessage({
        conversation_id: conversationId,
        role: 'assistant',
        content: completeText,
        parent_id: userMessage.id,
        citations: collectedCitations,
      });

      sendEvent('done', {
        message: assistantMessage,
      });

      res.end();
    } catch (streamErr: any) {
      console.error('[ChatController] Stream error:', streamErr);
      sendEvent('error', { error: streamErr.message || 'Stream processing failed.' });
      res.end();
    }
  } catch (err: any) {
    console.error('[ChatController] Top-level error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to process message.' });
    } else {
      res.end();
    }
  }
}

export async function updateMessageFeedback(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const { feedback } = req.body; // 'like' | 'dislike' | null

    if (feedback !== null && feedback !== 'like' && feedback !== 'dislike') {
      res.status(400).json({ error: "Feedback must be 'like', 'dislike', or null." });
      return;
    }

    const updated = await db.updateMessageFeedback(id, feedback);
    if (!updated) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    res.json({ message: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update feedback.' });
  }
}

export async function deleteMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const deleted = await db.deleteMessage(id);
    if (!deleted) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }

    res.json({ message: 'Message deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete message.' });
  }
}
