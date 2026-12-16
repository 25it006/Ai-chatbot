import { create } from 'zustand';
import { api, API_ORIGIN } from '../services/api.js';
import { useAuthStore } from './useAuthStore.js';
import { socketService } from '../services/socketService.js';
import type { Conversation, Message, LLMModel, Attachment, Citation } from '../types/index.js';


interface ChatState {
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: Message[];
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isStreaming: boolean;
  streamingContent: string;
  streamingCitations: Citation[];
  streamingToolStatus: string | null;
  abortController: AbortController | null;
  
  selectedModel: LLMModel;
  webSearchEnabled: boolean;
  autoTtsEnabled: boolean;
  sidebarOpen: boolean;
  searchQuery: string;
  attachments: Attachment[];
  isUploading: boolean;
  
  // Actions
  fetchConversations: (search?: string) => Promise<void>;
  selectConversation: (id: string | null) => Promise<void>;
  createNewChat: () => Promise<string | null>;
  renameConversation: (id: string, newTitle: string) => Promise<void>;
  togglePinConversation: (id: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  
  setSelectedModel: (model: LLMModel) => void;
  setWebSearchEnabled: (enabled: boolean) => void;
  setAutoTtsEnabled: (enabled: boolean) => void;
  setSidebarOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  addAttachment: (attachment: Attachment) => void;
  removeAttachment: (index: number) => void;
  clearAttachments: () => void;
  setIsUploading: (uploading: boolean) => void;
  
  sendMessage: (content: string) => Promise<void>;
  regenerateMessage: (messageId: string) => Promise<void>;
  stopStreaming: () => void;
  updateMessageFeedback: (messageId: string, feedback: 'like' | 'dislike' | null) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  activeConversationId: null,
  messages: [],
  isLoadingConversations: false,
  isLoadingMessages: false,
  isStreaming: false,
  streamingContent: '',
  streamingCitations: [],
  streamingToolStatus: null,
  abortController: null,

  selectedModel: (() => {
    const saved = localStorage.getItem('jv_model');
    if (
      !saved ||
      saved === 'nvidia/nemotron-4-340b-instruct' ||
      saved === 'nvidia/nemotron-3.5-bolt-e4b'
    ) {
      return 'minimaxai/minimax-m3.1-flash' as LLMModel;
    }
    return saved as LLMModel;
  })(),
  webSearchEnabled: true,
  autoTtsEnabled: false,
  sidebarOpen: true,
  searchQuery: '',
  attachments: [],
  isUploading: false,

  fetchConversations: async (search?: string) => {
    try {
      set({ isLoadingConversations: true });
      const data = await api.getConversations(search);
      set({ conversations: data.conversations, isLoadingConversations: false });
    } catch (err) {
      console.error('[ChatStore] Error fetching conversations:', err);
      set({ isLoadingConversations: false });
    }
  },

  selectConversation: async (id: string | null) => {
    if (!id) {
      set({ activeConversationId: null, messages: [], streamingContent: '', isStreaming: false });
      return;
    }

    try {
      set({ activeConversationId: id, isLoadingMessages: true, streamingContent: '', isStreaming: false });
      const data = await api.getConversation(id);
      set({ messages: data.messages, isLoadingMessages: false });
    } catch (err) {
      console.error('[ChatStore] Error fetching conversation:', err);
      set({ isLoadingMessages: false });
    }
  },

  createNewChat: async () => {
    try {
      const data = await api.createConversation('New Chat');
      const conv = data.conversation;
      set(state => ({
        conversations: [conv, ...state.conversations],
        activeConversationId: conv.id,
        messages: [],
        streamingContent: '',
        streamingCitations: [],
        attachments: [],
      }));
      return conv.id;
    } catch (err) {
      console.error('[ChatStore] Failed to create chat:', err);
      return null;
    }
  },

  renameConversation: async (id: string, newTitle: string) => {
    try {
      await api.updateConversation(id, { title: newTitle });
      set(state => ({
        conversations: state.conversations.map(c =>
          c.id === id ? { ...c, title: newTitle } : c
        ),
      }));
    } catch (err) {
      console.error('[ChatStore] Failed to rename conversation:', err);
    }
  },

  togglePinConversation: async (id: string) => {
    const conv = get().conversations.find(c => c.id === id);
    if (!conv) return;
    const newPinned = !conv.pinned;
    try {
      await api.updateConversation(id, { pinned: newPinned });
      set(state => {
        const updated = state.conversations.map(c =>
          c.id === id ? { ...c, pinned: newPinned } : c
        );
        return {
          conversations: updated.sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
          }),
        };
      });
    } catch (err) {
      console.error('[ChatStore] Failed to toggle pin:', err);
    }
  },

  deleteConversation: async (id: string) => {
    try {
      await api.deleteConversation(id);
      set(state => {
        const remaining = state.conversations.filter(c => c.id !== id);
        const nextActive = state.activeConversationId === id ? (remaining[0]?.id || null) : state.activeConversationId;
        return {
          conversations: remaining,
          activeConversationId: nextActive,
          messages: state.activeConversationId === id ? [] : state.messages,
        };
      });
    } catch (err) {
      console.error('[ChatStore] Failed to delete conversation:', err);
    }
  },

  setSelectedModel: (model: LLMModel) => {
    localStorage.setItem('jv_model', model);
    set({ selectedModel: model });
  },

  setWebSearchEnabled: (enabled: boolean) => set({ webSearchEnabled: enabled }),
  setAutoTtsEnabled: (enabled: boolean) => set({ autoTtsEnabled: enabled }),
  setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),
  setSearchQuery: (query: string) => set({ searchQuery: query }),

  addAttachment: (attachment: Attachment) =>
    set(state => ({ attachments: [...state.attachments, attachment] })),

  removeAttachment: (index: number) =>
    set(state => ({ attachments: state.attachments.filter((_, i) => i !== index) })),

  clearAttachments: () => set({ attachments: [] }),
  setIsUploading: (uploading: boolean) => set({ isUploading: uploading }),

  sendMessage: async (content: string) => {
    const {
      activeConversationId,
      createNewChat,
      selectedModel,
      webSearchEnabled,
      attachments,
      clearAttachments,
      autoTtsEnabled,
    } = get();

    let convId = activeConversationId;
    if (!convId) {
      convId = await createNewChat();
      if (!convId) {
        set(state => ({
          messages: [
            ...state.messages,
            {
              id: 'err-' + Date.now(),
              conversation_id: 'local',
              role: 'assistant',
              content: '⚠️ **Sign in required:** Please sign in (or click **One-Click Demo Account** in the Sign In modal) before sending a message.',
              created_at: new Date().toISOString(),
            },
          ],
        }));
        return;
      }
    }

    const currentAttachments = [...attachments];
    clearAttachments();

    // Prepare abort controller for SSE stream
    const controller = new AbortController();
    set({
      isStreaming: true,
      streamingContent: '',
      streamingCitations: [],
      streamingToolStatus: null,
      abortController: controller,
    });

    const token = useAuthStore.getState().accessToken;
    const customKeys = useAuthStore.getState().customApiKeys;

    let customKey: string | undefined = undefined;
    if (selectedModel.includes('claude')) customKey = customKeys.anthropic;
    if (selectedModel.includes('gpt')) customKey = customKeys.openai;
    if (selectedModel.includes('gemini')) customKey = customKeys.gemini;

    const wsConnected = socketService.getStatus() === 'connected';

    if (wsConnected) {
      return new Promise<void>((resolve) => {
        const cleanups: Array<() => void> = [];

        cleanups.push(
          socketService.on('chat:token', (data: any) => {
            if (data?.conversationId === convId) {
              set(state => ({
                streamingContent: state.streamingContent + (data.token || ''),
                streamingToolStatus: null,
              }));
            }
          })
        );

        cleanups.push(
          socketService.on('chat:status', (data: any) => {
            set({ streamingToolStatus: data?.text || 'Thinking…' });
          })
        );

        cleanups.push(
          socketService.on('chat:citation', (data: any) => {
            if (data?.citation) {
              set(state => ({
                streamingCitations: [...state.streamingCitations, data.citation],
              }));
            }
          })
        );

        cleanups.push(
          socketService.on('chat:done', (data: any) => {
            cleanups.forEach(c => c());
            if (data?.message) {
              set(state => ({
                messages: state.messages.some(m => m.id === data.message.id)
                  ? state.messages
                  : [...state.messages, data.message],
                isStreaming: false,
                streamingContent: '',
                streamingCitations: [],
                streamingToolStatus: null,
                abortController: null,
              }));

              get().fetchConversations();

              if (autoTtsEnabled && 'speechSynthesis' in window && data.message.content) {
                const utterance = new SpeechSynthesisUtterance(data.message.content.slice(0, 400));
                window.speechSynthesis.speak(utterance);
              }
            }
            resolve();
          })
        );

        cleanups.push(
          socketService.on('chat:error', (data: any) => {
            cleanups.forEach(c => c());
            set(state => ({
              isStreaming: false,
              streamingContent: '',
              streamingToolStatus: null,
              abortController: null,
              messages: [
                ...state.messages,
                {
                  id: 'err-' + Date.now(),
                  conversation_id: convId!,
                  role: 'assistant',
                  content: `⚠️ **Error generating response:** ${data?.error || 'WebSocket error'}`,
                  created_at: new Date().toISOString(),
                },
              ],
            }));
            resolve();
          })
        );

        socketService.send('chat:send', {
          conversationId: convId,
          content,
          model: selectedModel,
          attachments: currentAttachments,
          toolsEnabled: webSearchEnabled,
          customApiKey: customKey,
        });
      });
    }

    try {
      const response = await fetch(`${API_ORIGIN}/api/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          conversationId: convId,
          content,
          model: selectedModel,
          attachments: currentAttachments,
          toolsEnabled: webSearchEnabled,
          customApiKey: customKey,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Response body stream not available');


      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const block of lines) {
          const trimmed = block.trim();
          if (!trimmed) continue;

          let event = 'message';
          let dataStr = '';

          const eventMatch = trimmed.match(/^event:\s*(.+)$/m);
          if (eventMatch) event = eventMatch[1].trim();

          const dataMatch = trimmed.match(/^data:\s*(.+)$/m);
          if (dataMatch) dataStr = dataMatch[1].trim();

          if (!dataStr) continue;

          try {
            const data = JSON.parse(dataStr);

            if (event === 'user_message') {
              set(state => ({
                messages: [...state.messages, data],
              }));
            } else if (event === 'tool_start') {
              const label = data.toolName === 'web_search' ? '🔍 Searching live web...' : '🔗 Accessing web link...';
              set({ streamingToolStatus: label });
            } else if (event === 'citation') {
              set(state => ({
                streamingCitations: [...state.streamingCitations, data],
              }));
            } else if (event === 'token') {
              set(state => ({
                streamingContent: state.streamingContent + data.token,
                streamingToolStatus: null,
              }));
            } else if (event === 'done') {
              set(state => ({
                messages: [...state.messages, data.message],
                isStreaming: false,
                streamingContent: '',
                streamingCitations: [],
                streamingToolStatus: null,
                abortController: null,
              }));

              // Refresh conversation list to capture updated timestamp / title
              get().fetchConversations();

              // Auto-TTS playback if enabled
              if (autoTtsEnabled && 'speechSynthesis' in window && data.message.content) {
                const utterance = new SpeechSynthesisUtterance(data.message.content.slice(0, 400));
                window.speechSynthesis.speak(utterance);
              }
              return;
            } else if (event === 'error') {
              throw new Error(data.error);
            }
          } catch (e: any) {
            console.error('[ChatStore] SSE event parse error:', e);
          }
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('[ChatStore] Stream error:', err);
        set(state => ({
          messages: [
            ...state.messages,
            {
              id: 'err-' + Date.now(),
              conversation_id: convId!,
              role: 'assistant',
              content: `⚠️ **Error generating response:** ${err.message}`,
              created_at: new Date().toISOString(),
            },
          ],
        }));
      }
    } finally {
      set({
        isStreaming: false,
        streamingContent: '',
        streamingCitations: [],
        streamingToolStatus: null,
        abortController: null,
      });
    }
  },

  regenerateMessage: async (messageId: string) => {
    const { messages, sendMessage } = get();
    const targetIdx = messages.findIndex(m => m.id === messageId);
    if (targetIdx === -1) return;

    // Find previous user message
    let lastUserPrompt = '';
    for (let i = targetIdx; i >= 0; i--) {
      if (messages[i].role === 'user') {
        lastUserPrompt = messages[i].content;
        break;
      }
    }

    if (lastUserPrompt) {
      // Remove target assistant message and resend
      try {
        await api.deleteMessage(messageId);
        set(state => ({
          messages: state.messages.filter(m => m.id !== messageId),
        }));
        await sendMessage(lastUserPrompt);
      } catch (err) {
        console.error('[ChatStore] Failed to regenerate:', err);
      }
    }
  },

  stopStreaming: () => {
    const { abortController } = get();
    if (abortController) {
      abortController.abort();
      set({
        isStreaming: false,
        streamingContent: '',
        streamingToolStatus: null,
        abortController: null,
      });
    }
  },

  updateMessageFeedback: async (messageId: string, feedback: 'like' | 'dislike' | null) => {
    try {
      await api.updateFeedback(messageId, feedback);
      set(state => ({
        messages: state.messages.map(m =>
          m.id === messageId ? { ...m, feedback } : m
        ),
      }));
    } catch (err) {
      console.error('[ChatStore] Failed to update feedback:', err);
    }
  },

  deleteMessage: async (messageId: string) => {
    try {
      await api.deleteMessage(messageId);
      set(state => ({
        messages: state.messages.filter(m => m.id !== messageId),
      }));
    } catch (err) {
      console.error('[ChatStore] Failed to delete message:', err);
    }
  },
}));

// Real-time multi-tab & multi-device sync
socketService.on('chat:message_added', (data: any) => {
  if (!data?.message) return;
  const currentActive = useChatStore.getState().activeConversationId;
  if (data.conversationId === currentActive) {
    useChatStore.setState(state => {
      if (state.messages.some(m => m.id === data.message.id)) return state;
      return { messages: [...state.messages, data.message] };
    });
  }
  useChatStore.getState().fetchConversations();
});

