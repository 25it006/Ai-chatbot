import { useAuthStore } from '../store/useAuthStore.js';
import type { Conversation, Message, User, Attachment, SearchHit } from '../types/index.js';

export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const BASE_URL = `${API_ORIGIN}/api`;

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = useAuthStore.getState().accessToken;

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 401) {
    // Attempt automatic refresh token
    try {
      const refreshRes = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (refreshRes.ok) {
        const refreshData = await refreshRes.json();
        useAuthStore.getState().setAuth(refreshData.user, refreshData.accessToken);
        // Retry original request with new token
        headers['Authorization'] = `Bearer ${refreshData.accessToken}`;
        const retryRes = await fetch(`${BASE_URL}${endpoint}`, {
          ...options,
          headers,
          credentials: 'include',
        });
        if (!retryRes.ok) {
          const errData = await retryRes.json().catch(() => ({}));
          throw new Error(errData.error || `Request failed with status ${retryRes.status}`);
        }
        return retryRes.json();
      } else {
        useAuthStore.getState().logout();
      }
    } catch {
      useAuthStore.getState().logout();
    }
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || `HTTP error ${response.status}`);
  }

  return response.json();
}

export const api = {
  // Auth
  register: (data: { name: string; email: string; password: string; avatar_url?: string }) =>
    request<{ user: User; accessToken: string; message: string }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  login: (data: { email: string; password: string }) =>
    request<{ user: User; accessToken: string; message: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  logout: () =>
    request<{ message: string }>('/auth/logout', {
      method: 'POST',
    }),

  getMe: () => request<{ user: User }>('/auth/me'),

  forgotPassword: (email: string) =>
    request<{ message: string; devResetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, newPassword: string) =>
    request<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    }),

  updateProfile: (data: { name?: string; avatar_url?: string }) =>
    request<{ user: User; message: string }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  deleteAccount: () =>
    request<{ message: string }>('/auth/account', {
      method: 'DELETE',
    }),

  // Conversations
  getConversations: (search?: string) =>
    request<{ conversations: Conversation[] }>(`/conversations${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  createConversation: (title?: string) =>
    request<{ conversation: Conversation }>('/conversations', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),

  getConversation: (id: string) =>
    request<{ conversation: Conversation; messages: Message[] }>(`/conversations/${id}`),

  updateConversation: (id: string, updates: { title?: string; pinned?: boolean }) =>
    request<{ conversation: Conversation }>(`/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }),

  deleteConversation: (id: string) =>
    request<{ message: string }>(`/conversations/${id}`, {
      method: 'DELETE',
    }),

  searchFullText: (query: string, filter?: string) =>
    request<{ results: SearchHit[] }>(
      `/conversations/search/query?q=${encodeURIComponent(query)}${filter ? `&filter=${encodeURIComponent(filter)}` : ''}`
    ),


  // Messages & Actions
  updateFeedback: (messageId: string, feedback: 'like' | 'dislike' | null) =>
    request<{ message: Message }>(`/chat/messages/${messageId}/feedback`, {
      method: 'PATCH',
      body: JSON.stringify({ feedback }),
    }),

  deleteMessage: (messageId: string) =>
    request<{ message: string }>(`/chat/messages/${messageId}`, {
      method: 'DELETE',
    }),

  // Uploads
  uploadFile: async (file: File): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('file', file);
    return request<Attachment>('/upload', {
      method: 'POST',
      body: formData,
    });
  },

  // Audio Transcription
  transcribeAudio: async (file: File): Promise<{ transcription: string; fileName: string }> => {
    const formData = new FormData();
    formData.append('audio', file);
    return request<{ transcription: string; fileName: string }>('/audio/transcribe', {
      method: 'POST',
      body: formData,
    });
  },
};
