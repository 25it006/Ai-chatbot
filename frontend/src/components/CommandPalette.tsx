import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, MessageSquare, Calendar, Zap } from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import type { Conversation, Message } from '../types/index.js';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SearchResult {
  conversation: Conversation;
  matchedMessages: Array<{
    message: Message;
    snippet: string;
  }>;
  matchType: 'title' | 'content';
}

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) =>
    re.test(part) ? <mark key={i} className="search-hit">{part}</mark> : part
  );
}

function formatRelativeTime(dateStr: string): string {
  const now = Date.now();
  const ts = new Date(dateStr).getTime();
  const diff = now - ts;
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(diff / 3_600_000);
  const days = Math.floor(diff / 86_400_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const { conversations, messages, selectConversation, createNewChat } = useChatStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Debounced search across conversation titles
  const performSearch = useCallback((q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    const lower = q.toLowerCase();
    const found: SearchResult[] = [];

    for (const conv of conversations) {
      const titleMatch = conv.title.toLowerCase().includes(lower);
      // We search active messages only (full-content search would need backend)
      const matchedMessages = messages
        .filter(m => m.conversation_id === conv.id && m.content.toLowerCase().includes(lower))
        .slice(0, 2)
        .map(m => {
          const idx = m.content.toLowerCase().indexOf(lower);
          const start = Math.max(0, idx - 30);
          const end = Math.min(m.content.length, idx + q.length + 60);
          return {
            message: m,
            snippet: (start > 0 ? '…' : '') + m.content.slice(start, end) + (end < m.content.length ? '…' : ''),
          };
        });

      if (titleMatch || matchedMessages.length > 0) {
        found.push({
          conversation: conv,
          matchedMessages,
          matchType: titleMatch ? 'title' : 'content',
        });
      }
    }
    setResults(found.slice(0, 12));
    setSelectedIdx(0);
  }, [conversations, messages]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => performSearch(query), 180);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, performSearch]);

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const items = query.trim() ? results : conversations.slice(0, 8);
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(i => Math.min(i + 1, items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Escape') { onClose(); }
    else if (e.key === 'Enter') {
      if (query.toLowerCase().startsWith('new chat') || query.toLowerCase() === 'new') {
        createNewChat(); onClose();
      } else if (query.trim() && results[selectedIdx]) {
        selectConversation(results[selectedIdx].conversation.id); onClose();
      } else if (!query.trim() && conversations[selectedIdx]) {
        selectConversation(conversations[selectedIdx].id); onClose();
      }
    }
  };

  if (!isOpen) return null;

  const recentConvs = conversations.slice(0, 6);
  const showResults = query.trim().length > 0;

  const quickActions = [
    { icon: <Zap className="w-3.5 h-3.5" />, label: 'New Chat', action: () => { createNewChat(); onClose(); }, shortcut: 'Enter' },
  ];

  return (
    <div
      className="cmd-palette-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        className="cmd-palette-panel corner-frame"
        onClick={e => e.stopPropagation()}
      >
        {/* Search Input */}
        <div
          className="flex items-center gap-3 px-4 py-3.5 border-b"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Search conversations, or type "new chat"…'
            className="flex-1 bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)', caretColor: 'var(--accent-bright)' }}
            aria-label="Search"
            autoComplete="off"
          />
          {query && (
            <button onClick={() => setQuery('')} className="btn-ghost p-1">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd
            className="px-1.5 py-0.5 rounded text-[10px] font-mono"
            style={{ background: 'var(--bg-tertiary)', color: 'var(--text-muted)', border: '1px solid var(--hairline)' }}
          >
            ESC
          </kbd>
        </div>

        {/* Body */}
        <div className="max-h-[380px] overflow-y-auto p-2">
          {!showResults && (
            <>
              {/* Quick actions */}
              <div className="px-2 py-1.5 mb-1">
                <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                  Quick Actions
                </p>
              </div>
              {quickActions.map((a, i) => (
                <button
                  key={i}
                  onClick={a.action}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all"
                  style={{
                    background: selectedIdx === i ? 'rgba(122,20,32,0.18)' : 'transparent',
                    color: 'var(--text-secondary)',
                  }}
                  onMouseEnter={() => setSelectedIdx(i)}
                >
                  <span style={{ color: 'var(--accent-bright)' }}>{a.icon}</span>
                  <span className="flex-1 text-xs font-medium">{a.label}</span>
                  <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-tertiary)', color: 'var(--text-muted)', border: '1px solid var(--hairline)' }}>{a.shortcut}</kbd>
                </button>
              ))}

              {/* Recent conversations */}
              {recentConvs.length > 0 && (
                <>
                  <div className="px-2 py-1.5 mt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                      Recent Conversations
                    </p>
                  </div>
                  {recentConvs.map((conv, i) => (
                    <button
                      key={conv.id}
                      onClick={() => { selectConversation(conv.id); onClose(); }}
                      className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all"
                      style={{
                        background: selectedIdx === i + 1 ? 'rgba(122,20,32,0.18)' : 'transparent',
                        color: 'var(--text-secondary)',
                      }}
                      onMouseEnter={() => setSelectedIdx(i + 1)}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      <span className="flex-1 truncate text-xs">{conv.title}</span>
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {formatRelativeTime(conv.updated_at)}
                      </span>
                    </button>
                  ))}
                </>
              )}
            </>
          )}

          {showResults && results.length === 0 && (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No conversations matching "{query}"
            </div>
          )}

          {showResults && results.length > 0 && (
            <>
              <div className="px-2 py-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                  {results.length} result{results.length !== 1 ? 's' : ''}
                </p>
              </div>
              {results.map((r, i) => (
                <button
                  key={r.conversation.id}
                  onClick={() => { selectConversation(r.conversation.id); onClose(); }}
                  className="w-full flex flex-col gap-1 px-3 py-2.5 rounded-lg text-left transition-all mb-0.5"
                  style={{
                    background: selectedIdx === i ? 'rgba(122,20,32,0.18)' : 'transparent',
                    border: selectedIdx === i ? '1px solid var(--border-accent)' : '1px solid transparent',
                  }}
                  onMouseEnter={() => setSelectedIdx(i)}
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-bright)' }} />
                    <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {highlightMatch(r.conversation.title, query)}
                    </span>
                    <span className="ml-auto text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {formatRelativeTime(r.conversation.updated_at)}
                    </span>
                  </div>
                  {r.matchedMessages.map((mm, j) => (
                    <p key={j} className="text-[11px] pl-5 leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                      {highlightMatch(mm.snippet, query)}
                    </p>
                  ))}
                </button>
              ))}
            </>
          )}
        </div>

        {/* Footer hint */}
        <div
          className="px-4 py-2 flex items-center gap-4 border-t text-[10px]"
          style={{ borderColor: 'var(--hairline)', color: 'var(--text-muted)' }}
        >
          <span><kbd className="font-mono">↑↓</kbd> navigate</span>
          <span><kbd className="font-mono">Enter</kbd> open</span>
          <span><kbd className="font-mono">Esc</kbd> close</span>
          <span className="ml-auto flex items-center gap-1.5">
            <Calendar className="w-3 h-3" />
            {conversations.length} total conversations
          </span>
        </div>
      </div>
    </div>
  );
};
