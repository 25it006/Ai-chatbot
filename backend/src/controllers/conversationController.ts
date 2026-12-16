import { Response } from 'express';
import { db } from '../db/index.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

export async function getConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const search = req.query.search as string | undefined;
    const conversations = await db.getConversationsByUserId(req.user.id, search);
    res.json({ conversations });
  } catch (err) {
    console.error('[Conversations] Get error:', err);
    res.status(500).json({ error: 'Failed to retrieve conversations.' });
  }
}

export async function searchConversationsAndMessages(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const query = (req.query.q as string) || '';
    const filter = (req.query.filter as string) || undefined;
    const results = await db.searchFullText(req.user.id, query, filter);
    res.json({ results });
  } catch (err) {
    console.error('[Conversations] Full-text search error:', err);
    res.status(500).json({ error: 'Failed to search conversations and messages.' });
  }
}


export async function createConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { title } = req.body;
    const conversation = await db.createConversation(req.user.id, title || 'New Chat');
    res.status(201).json({ conversation });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create conversation.' });
  }
}

export async function getConversationById(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const conversation = await db.getConversationById(id, req.user.id);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = await db.getMessagesByConversationId(id);
    res.json({ conversation, messages });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch conversation details.' });
  }
}

export async function updateConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const { title, pinned } = req.body;
    const updates: any = {};
    if (typeof title === 'string') updates.title = title.trim();
    if (typeof pinned === 'boolean') updates.pinned = pinned;

    const updated = await db.updateConversation(id, req.user.id, updates);
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    res.json({ conversation: updated });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update conversation.' });
  }
}

export async function deleteConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const success = await db.deleteConversation(id, req.user.id);
    if (!success) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    res.json({ message: 'Conversation deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete conversation.' });
  }
}

export async function exportConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { id } = req.params;
    const format = (req.query.format as string) || 'json';

    const conversation = await db.getConversationById(id, req.user.id);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const messages = await db.getMessagesByConversationId(id);

    if (format === 'markdown' || format === 'md') {
      let md = `# ${conversation.title}\n\n`;
      md += `*Exported on: ${new Date().toLocaleString()}*\n\n---\n\n`;

      for (const msg of messages) {
        const sender = msg.role === 'user' ? '👤 **You**' : '🤖 **JD Varshan Bot**';
        md += `### ${sender} (${new Date(msg.created_at).toLocaleTimeString()})\n\n`;
        md += `${msg.content}\n\n`;

        if (msg.citations && msg.citations.length > 0) {
          md += `**Sources:**\n`;
          for (const c of msg.citations) {
            md += `- [${c.title}](${c.url})\n`;
          }
          md += `\n`;
        }
        md += `---\n\n`;
      }

      res.setHeader('Content-Type', 'text/markdown');
      res.setHeader('Content-Disposition', `attachment; filename="${conversation.title.replace(/[^a-z0-9]/gi, '_')}.md"`);
      res.send(md);
      return;
    }

    // Default JSON format
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="${conversation.title.replace(/[^a-z0-9]/gi, '_')}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      conversation,
      messages,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to export conversation.' });
  }
}
