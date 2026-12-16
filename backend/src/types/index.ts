export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  avatar_url?: string;
  email_verified: boolean;
  verification_token?: string;
  reset_token?: string;
  reset_token_expires?: string;
  failed_login_attempts: number;
  locked_until?: string;
  created_at: string;
}

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  avatar_url?: string;
  email_verified: boolean;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: string;
  message_id?: string;
  file_name: string;
  file_url: string;
  file_type: string;
  file_size: number;
  extracted_text?: string;
  created_at: string;
}

export interface Citation {
  title: string;
  url: string;
  snippet: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  parent_id?: string;
  attachments?: Attachment[];
  citations?: Citation[];
  feedback?: 'like' | 'dislike' | null;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  refresh_token_hash: string;
  expires_at: string;
  created_at: string;
}

export type LLMProviderType = 'mock' | 'anthropic' | 'openai' | 'gemini';

export interface ChatStreamOptions {
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    attachments?: Attachment[];
  }>;
  model: string;
  systemPrompt?: string;
  toolsEnabled?: boolean;
  customApiKey?: string;
  onToken: (token: string) => Promise<void> | void;
  onCitation?: (citation: Citation) => Promise<void> | void;
  onToolStart?: (toolName: string, query: string) => Promise<void> | void;
  onComplete?: (fullText: string) => Promise<void> | void;
  onError?: (err: Error) => Promise<void> | void;
}

export interface AIProvider {
  name: string;
  streamChat(options: ChatStreamOptions): Promise<string>;
}

export interface SearchMatch {
  messageId?: string;
  role?: 'user' | 'assistant';
  snippet: string;
  createdAt?: string;
  matchType: 'title' | 'content';
}

export interface SearchHit {
  conversationId: string;
  conversationTitle: string;
  updatedAt: string;
  matches: SearchMatch[];
}


