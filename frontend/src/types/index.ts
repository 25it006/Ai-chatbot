export interface User {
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
  id?: string;
  file_name: string;
  file_url: string;
  file_type: string;
  file_size: number;
  extracted_text?: string;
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
  isStreaming?: boolean;
}

export type LLMModel =
  // NVIDIA NIM models
  | 'minimaxai/minimax-m3.1-flash'
  | 'nvidia/nemotron-3.5-bolt-e4b'
  | 'nvidia/nemotron-3.5-lightning-30b-a3b'
  | 'nvidia/nemotron-4-340b-instruct'
  | 'nvidia/llama3-chatqa-1.5-70b'
  | 'nvidia/mistral-nemo-minitron-8b-8k-instruct'
  // Legacy / other providers
  | 'claude-3-5-sonnet-20241022'
  | 'gpt-4o'
  | 'gemini-1.5-pro'
  | 'mock-ai';

export interface ModelOption {
  id: LLMModel;
  name: string;
  provider: 'NVIDIA' | 'Anthropic' | 'OpenAI' | 'Google' | 'Mock';
  badge: string;
  description: string;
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

