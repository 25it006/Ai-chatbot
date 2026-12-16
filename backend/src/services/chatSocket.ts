import { Server as SocketIOServer, Socket } from 'socket.io';
import { db } from '../db/index.js';
import { getAIProvider } from '../adapters/ai/factory.js';
import type { Attachment, Citation } from '../types/index.js';

export function registerChatSocket(io: SocketIOServer, socket: Socket) {
  const userId = socket.data.userId as string | undefined;

  // Typing indicator
  socket.on('chat:typing', (data: { conversationId: string; isTyping: boolean }) => {
    if (!userId) return;
    socket.to(`user:${userId}`).emit('chat:typing', {
      userId,
      conversationId: data.conversationId,
      isTyping: data.isTyping,
    });
  });

  // Main real-time chat message pipeline
  socket.on('chat:send', async (payload: {
    conversationId: string;
    content: string;
    model?: string;
    attachments?: Attachment[];
    toolsEnabled?: boolean;
    customApiKey?: string;
  }) => {
    if (!userId) {
      socket.emit('chat:error', { error: 'Authentication required for real-time chat.' });
      return;
    }

    const {
      conversationId,
      content,
      model = 'gpt-4o',
      attachments = [],
      toolsEnabled = true,
      customApiKey,
    } = payload;

    if (!conversationId) {
      socket.emit('chat:error', { error: 'conversationId is required.' });
      return;
    }

    if (!content && (!attachments || attachments.length === 0)) {
      socket.emit('chat:error', { error: 'Message content or attachment is required.' });
      return;
    }

    try {
      // 1. Verify conversation belongs to user
      const conv = await db.getConversationById(conversationId, userId);
      if (!conv) {
        socket.emit('chat:error', { error: 'Conversation not found.' });
        return;
      }

      // 2. Save User Message
      const userMessage = await db.createMessage({
        conversation_id: conversationId,
        role: 'user',
        content: content || '',
        attachments: attachments as Attachment[],
        citations: [],
      });

      // Auto-update conversation title if default
      if (conv.title === 'New Chat' || conv.title === 'New Conversation') {
        const cleanTitle = (content || attachments[0]?.file_name || 'Chat')
          .slice(0, 32)
          .trim();
        await db.updateConversation(conversationId, userId, { title: cleanTitle });
      }

      // Broadcast new message to ALL tabs of this user for multi-tab sync!
      io.to(`user:${userId}`).emit('chat:message_added', {
        conversationId,
        message: userMessage,
      });

      // 3. Emit initial live status chips
      if (attachments.length > 0) {
        const firstAudio = attachments.find(a => a.file_type.startsWith('audio/'));
        const firstDoc = attachments.find(a => !a.file_type.startsWith('audio/') && !a.file_type.startsWith('image/'));
        const firstImage = attachments.find(a => a.file_type.startsWith('image/'));

        if (firstAudio) {
          socket.emit('chat:status', { emoji: '🎙️', text: 'Transcribing audio…' });
        } else if (firstDoc) {
          socket.emit('chat:status', { emoji: '📄', text: `Reading ${firstDoc.file_name}…` });
        } else if (firstImage) {
          socket.emit('chat:status', { emoji: '🖼️', text: 'Analyzing image…' });
        }
      }

      // 4. Fetch conversation history for prompt context
      const pastMessages = await db.getMessagesByConversationId(conversationId);
      const provider = getAIProvider(model, customApiKey);
      const collectedCitations: Citation[] = [];
      let completeText = '';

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
          socket.emit('chat:token', { conversationId, token });
        },
        onToolStart: async (toolName: string, query: string) => {
          const isWeb = toolName === 'web_search' || toolName.includes('search');
          const isImage = toolName === 'image_generation';
          const isPpt = toolName === 'ppt_generation';
          const emoji = isWeb ? '🔎' : isImage ? '🎨' : isPpt ? '📊' : '⚙️';
          const text = isWeb
            ? 'Searching the web…'
            : isImage
              ? 'Generating image…'
              : isPpt
                ? 'Creating PowerPoint presentation…'
                : `Using tool ${toolName}…`;
          socket.emit('chat:status', {
            emoji,
            text,
            toolName,
            query,
          });
        },
        onCitation: async (citation: Citation) => {
          collectedCitations.push(citation);
          socket.emit('chat:citation', { conversationId, citation });
        },
      });

      // 5. Save assistant message to DB
      const assistantMessage = await db.createMessage({
        conversation_id: conversationId,
        role: 'assistant',
        content: completeText,
        parent_id: userMessage.id,
        citations: collectedCitations,
      });

      // 6. Complete generation & notify all tabs
      socket.emit('chat:done', {
        conversationId,
        message: assistantMessage,
      });

      // Sync across all tabs
      io.to(`user:${userId}`).emit('chat:message_added', {
        conversationId,
        message: assistantMessage,
      });
    } catch (err: any) {
      console.error('[ChatSocket] Error processing message:', err);
      socket.emit('chat:error', {
        conversationId,
        error: err.message || 'Stream processing failed.',
      });
    }
  });
}
