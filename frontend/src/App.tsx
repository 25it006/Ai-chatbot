import React, { useState, useEffect, useCallback } from 'react';
import { Sidebar } from './components/Sidebar.js';
import { Header } from './components/Header.js';
import { ChatFeed } from './components/ChatFeed.js';
import { InputBar } from './components/InputBar.js';
import { AuthModal } from './components/AuthModal.js';
import { SettingsModal } from './components/SettingsModal.js';
import { CommandPalette } from './components/CommandPalette.js';
import { useAuthStore } from './store/useAuthStore.js';
import { useChatStore } from './store/useChatStore.js';
import { socketService } from './services/socketService.js';
import type { ConnectionStatus } from './services/socketService.js';

export const App: React.FC = () => {
  const { initialize, isAuthenticated, theme, accessToken } = useAuthStore();
  const { fetchConversations } = useChatStore();

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('offline');

  // Boot
  useEffect(() => {
    initialize();
  }, [initialize]);

  // Fetch conversations when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      fetchConversations();
    }
  }, [isAuthenticated, fetchConversations]);

  // WebSocket — connect when authenticated
  useEffect(() => {
    if (isAuthenticated && accessToken) {
      socketService.connect(accessToken);
      const unsub = socketService.onStatusChange(setConnStatus);
      return () => {
        unsub();
        socketService.disconnect();
      };
    }
  }, [isAuthenticated, accessToken]);

  // Listen for cross-tab sync events: new messages from other tabs/devices
  useEffect(() => {
    const unsub = socketService.on('new_message', () => {
      // Refresh to pull in messages sent from other tabs
      fetchConversations();
    });
    return () => unsub();
  }, [fetchConversations]);

  // Global keyboard shortcut: Cmd/Ctrl+K → open command palette
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setCmdPaletteOpen(prev => !prev);
    }
    if (e.key === 'Escape') {
      setCmdPaletteOpen(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const bgClass = theme === 'dark'
    ? 'dark'
    : 'light';

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden ${bgClass}`}
      style={{ background: 'var(--gradient-bg)' }}
    >
      {/* ARIA live region — screen readers announce streaming status */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="sr-only"
        id="live-status-region"
      />

      {/* Sidebar */}
      <Sidebar
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenCommandPalette={() => setCmdPaletteOpen(true)}
      />

      {/* Main Chat Pane */}
      <main
        className="flex-1 flex flex-col h-full min-w-0 relative"
        style={{ background: 'transparent' }}
      >
        <Header
          connStatus={connStatus}
          onOpenCommandPalette={() => setCmdPaletteOpen(true)}
        />
        <ChatFeed />
        <InputBar />
      </main>

      {/* Modals */}
      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <SettingsModal isOpen={settingsModalOpen} onClose={() => setSettingsModalOpen(false)} />

      {/* Command Palette (Cmd+K) */}
      <CommandPalette isOpen={cmdPaletteOpen} onClose={() => setCmdPaletteOpen(false)} />
    </div>
  );
};

export default App;
