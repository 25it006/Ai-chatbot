import { create } from 'zustand';
import type { User } from '../types/index.js';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  theme: 'dark' | 'light';
  customApiKeys: {
    anthropic?: string;
    openai?: string;
    gemini?: string;
  };
  setAuth: (user: User, token: string) => void;
  setToken: (token: string) => void;
  setUser: (user: User) => void;
  logout: () => void;
  toggleTheme: () => void;
  setCustomApiKey: (provider: 'anthropic' | 'openai' | 'gemini', key: string) => void;
  initialize: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: localStorage.getItem('jv_access_token'),
  isAuthenticated: Boolean(localStorage.getItem('jv_access_token')),
  isLoading: true,
  theme: (localStorage.getItem('jv_theme') as 'dark' | 'light') || 'dark',
  customApiKeys: {
    anthropic: localStorage.getItem('jv_key_anthropic') || '',
    openai: localStorage.getItem('jv_key_openai') || '',
    gemini: localStorage.getItem('jv_key_gemini') || '',
  },

  setAuth: (user, token) => {
    localStorage.setItem('jv_access_token', token);
    localStorage.setItem('jv_user', JSON.stringify(user));
    set({ user, accessToken: token, isAuthenticated: true, isLoading: false });
  },

  setToken: (token) => {
    localStorage.setItem('jv_access_token', token);
    set({ accessToken: token, isAuthenticated: true });
  },

  setUser: (user) => {
    localStorage.setItem('jv_user', JSON.stringify(user));
    set({ user });
  },

  logout: () => {
    localStorage.removeItem('jv_access_token');
    localStorage.removeItem('jv_user');
    set({ user: null, accessToken: null, isAuthenticated: false, isLoading: false });
  },

  toggleTheme: () => {
    const nextTheme = get().theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('jv_theme', nextTheme);
    if (nextTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }
    set({ theme: nextTheme });
  },

  setCustomApiKey: (provider, key) => {
    const nextKeys = { ...get().customApiKeys, [provider]: key };
    localStorage.setItem(`jv_key_${provider}`, key);
    set({ customApiKeys: nextKeys });
  },

  initialize: () => {
    const savedUser = localStorage.getItem('jv_user');
    const token = localStorage.getItem('jv_access_token');
    const savedTheme = (localStorage.getItem('jv_theme') as 'dark' | 'light') || 'dark';

    if (savedTheme === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    }

    if (savedUser && token) {
      try {
        set({ user: JSON.parse(savedUser), accessToken: token, isAuthenticated: true, isLoading: false });
      } catch {
        set({ isLoading: false });
      }
    } else {
      set({ isLoading: false });
    }
  },
}));
