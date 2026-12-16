import React, { useState, useRef, useCallback } from 'react';
import {
  Plus,
  Search,
  Pin,
  PinOff,
  Edit2,
  Trash2,
  Settings,
  LogOut,
  Moon,
  Sun,
  Check,
  X,
  MessageSquare,
  Command,
  FileText,
  Image as ImageIcon,
  Mic,
  Calendar,
  Clock,
  Loader2,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { api } from '../services/api.js';
import type { Conversation, SearchHit } from '../types/index.js';

interface SidebarProps {
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenCommandPalette: () => void;
}

type FilterKey = 'today' | 'week' | 'files' | 'images' | 'voice' | null;

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={i} className="search-hit">{part}</mark>
    ) : (
      part
    )
  );
}

function formatRelativeDate(dateStr: string): string {
  const now = Date.now();
  const ts = new Date(dateStr).getTime();
  const diff = now - ts;
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenSettings, onOpenAuth, onOpenCommandPalette }) => {
  const {
    conversations,
    activeConversationId,
    selectConversation,
    createNewChat,
    renameConversation,
    togglePinConversation,
    deleteConversation,
    sidebarOpen,
    setSidebarOpen,
  } = useChatStore();

  const { user, isAuthenticated, logout, theme, toggleTheme } = useAuthStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [localQuery, setLocalQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterKey>(null);
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced full-text search across titles AND message content via backend
  const runFullTextSearch = useCallback((q: string, filter: FilterKey) => {
    if (!q.trim() && !filter) {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.searchFullText(q.trim(), filter || undefined);
        setSearchResults(res.results || []);
      } catch (err) {
        console.error('[Sidebar] Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 250);
  }, []);

  const handleSearch = (q: string) => {
    setLocalQuery(q);
    runFullTextSearch(q, activeFilter);
  };

  const handleFilterClick = (key: FilterKey) => {
    const next = activeFilter === key ? null : key;
    setActiveFilter(next);
    runFullTextSearch(localQuery, next);
  };

  const handleStartRename = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title);
  };

  const handleSaveRename = (id: string, e: React.FormEvent) => {
    e.preventDefault();
    if (editTitle.trim()) renameConversation(id, editTitle.trim());
    setEditingId(null);
  };

  // Date-range and feature filters
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekStart = todayStart - 6 * 86_400_000;

  const applyFilter = (convs: Conversation[]): Conversation[] => {
    if (!activeFilter) return convs;
    const ts = (c: Conversation) => new Date(c.updated_at).getTime();
    if (activeFilter === 'today') return convs.filter(c => ts(c) >= todayStart);
    if (activeFilter === 'week') return convs.filter(c => ts(c) >= weekStart);
    if (activeFilter === 'files') return convs.filter(c => /\.(pdf|doc|docx|csv|txt|md|xlsx)/i.test(c.title));
    if (activeFilter === 'images') return convs.filter(c => /\.(jpg|png|gif|webp|image)/i.test(c.title));
    if (activeFilter === 'voice') return convs.filter(c => /\.(mp3|wav|audio|voice)/i.test(c.title));
    return convs;
  };

  const filteredConversations = applyFilter(conversations);

  const renderSearchHit = (hit: SearchHit) => {
    const isActive = hit.conversationId === activeConversationId;
    return (
      <div
        key={hit.conversationId}
        onClick={() => {
          selectConversation(hit.conversationId);
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        className={`p-3 rounded-xl mb-2 transition-all cursor-pointer group corner-frame ${
          isActive ? 'ring-1 ring-[var(--accent-bright)]' : ''
        }`}
        style={{
          background: isActive ? 'rgba(122, 20, 32, 0.28)' : 'var(--glass-card)',
          border: '1px solid var(--hairline)',
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                background: 'linear-gradient(135deg, var(--rose-400), var(--rose-600))',
                boxShadow: '0 0 6px var(--accent-glow)',
              }}
            />
            <span className="font-semibold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
              {highlightMatch(hit.conversationTitle, localQuery)}
            </span>
          </div>
          <span className="text-[10px] shrink-0 font-mono" style={{ color: 'var(--text-muted)' }}>
            {formatRelativeDate(hit.updatedAt)}
          </span>
        </div>

        {hit.matches && hit.matches.length > 0 && (
          <div className="space-y-1 pl-4 mt-1 border-l" style={{ borderColor: 'var(--hairline-accent)' }}>
            {hit.matches.map((m, idx) => (
              <div
                key={idx}
                className="text-[11px] leading-relaxed line-clamp-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                {m.role && (
                  <span className="text-[9px] uppercase font-mono mr-1" style={{ color: 'var(--text-muted)' }}>
                    {m.role === 'user' ? 'You:' : 'AI:'}
                  </span>
                )}
                {highlightMatch(m.snippet, localQuery)}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };



  // Group by date
  const pinnedConvs = filteredConversations.filter(c => c.pinned);
  const unpinnedConvs = filteredConversations.filter(c => !c.pinned);

  const todayConvs = unpinnedConvs.filter(c => new Date(c.updated_at).getTime() >= todayStart);
  const yesterdayStart = todayStart - 86_400_000;
  const yesterdayConvs = unpinnedConvs.filter(c => {
    const ts = new Date(c.updated_at).getTime();
    return ts >= yesterdayStart && ts < todayStart;
  });
  const previous7Convs = unpinnedConvs.filter(c => {
    const ts = new Date(c.updated_at).getTime();
    return ts >= weekStart && ts < yesterdayStart;
  });
  const olderConvs = unpinnedConvs.filter(c => new Date(c.updated_at).getTime() < weekStart);

  const filters: Array<{ key: FilterKey; label: string; icon: React.ReactNode }> = [
    { key: 'today', label: 'Today', icon: <Clock className="w-2.5 h-2.5" /> },
    { key: 'week', label: 'This week', icon: <Calendar className="w-2.5 h-2.5" /> },
    { key: 'files', label: 'Has files', icon: <FileText className="w-2.5 h-2.5" /> },
    { key: 'images', label: 'Images', icon: <ImageIcon className="w-2.5 h-2.5" /> },
    { key: 'voice', label: 'Voice', icon: <Mic className="w-2.5 h-2.5" /> },
  ];

  const renderSectionLabel = (label: string) => (
    <div
      className="px-2 py-1 text-[9px] font-semibold uppercase tracking-widest flex items-center gap-1.5"
      style={{ color: 'var(--text-muted)' }}
    >
      <span className="hairline-accent" style={{ flex: 1, height: 1 }} />
      <span>{label}</span>
      <span className="hairline-accent" style={{ flex: 1, height: 1 }} />
    </div>
  );

  const renderConvItem = (conv: Conversation) => {
    const isActive = conv.id === activeConversationId;
    const isEditing = editingId === conv.id;

    if (isEditing) {
      return (
        <form
          key={conv.id}
          onSubmit={e => handleSaveRename(conv.id, e)}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg mb-0.5"
          style={{ background: 'var(--bg-tertiary)' }}
        >
          <input
            type="text"
            value={editTitle}
            onChange={e => setEditTitle(e.target.value)}
            className="flex-1 bg-transparent text-xs focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
            autoFocus
          />
          <button type="submit" className="p-1" style={{ color: '#4ade80' }} title="Save">
            <Check className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setEditingId(null)} className="p-1" style={{ color: 'var(--text-muted)' }} title="Cancel">
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      );
    }

    return (
      <div
        key={conv.id}
        onClick={() => {
          selectConversation(conv.id);
          if (window.innerWidth < 768) setSidebarOpen(false);
        }}
        className={`sidebar-conv-item group mb-0.5 ${isActive ? 'active' : ''}`}
      >
        <div className="flex items-center gap-2 truncate flex-1 min-w-0">
          <MessageSquare
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: isActive ? 'var(--accent-bright)' : 'var(--text-muted)' }}
          />
          <span className="truncate" style={{ color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
            {conv.title}
          </span>
        </div>
        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 ml-1">
          <button
            onClick={e => { e.stopPropagation(); togglePinConversation(conv.id); }}
            className="btn-ghost p-1"
            style={{ color: conv.pinned ? 'var(--accent-bright)' : undefined }}
            title={conv.pinned ? 'Unpin' : 'Pin to top'}
          >
            {conv.pinned ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3" />}
          </button>
          <button
            onClick={e => handleStartRename(conv, e)}
            className="btn-ghost p-1"
            title="Rename"
          >
            <Edit2 className="w-3 h-3" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); if (confirm('Delete this conversation?')) deleteConversation(conv.id); }}
            className="btn-ghost p-1"
            style={{ color: 'var(--rose-400)' }}
            title="Delete"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 md:hidden"
          style={{ background: 'rgba(13,2,4,0.7)', backdropFilter: 'blur(4px)' }}
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-72 flex flex-col transition-transform duration-200 ease-in-out select-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0 md:w-0 md:overflow-hidden md:border-none'
        }`}
        style={{
          background: 'var(--bg-sidebar)',
          borderRight: `1px solid var(--hairline)`,
        }}
      >
        {/* Brand Header */}
        <div
          className="p-4 flex items-center justify-between corner-frame"
          style={{ borderBottom: '1px solid var(--hairline)' }}
        >
          <div className="flex items-center gap-3">
            {/* JV Emblem — rose gradient */}
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'linear-gradient(135deg, var(--rose-700), var(--rose-500))',
                boxShadow: '0 0 16px var(--accent-glow)',
              }}
            >
              <span
                className="font-display font-bold text-sm"
                style={{ color: '#f5f0ee', letterSpacing: '-0.03em' }}
              >
                JV
              </span>
            </div>

            <div>
              <div
                className="font-display font-semibold text-sm flex items-center gap-1.5"
                style={{ color: 'var(--text-primary)' }}
              >
                JD Varshan
                <span
                  className="text-[9px] font-body font-semibold px-1.5 py-0.5 rounded-full"
                  style={{
                    background: 'rgba(122,20,32,0.25)',
                    color: 'var(--rose-200)',
                    border: '1px solid var(--border-accent)',
                  }}
                >
                  AI
                </span>
              </div>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Elegant Intelligence</p>
            </div>
          </div>
        </div>

        {/* New Chat + Search + Filters */}
        <div className="p-3 space-y-2" style={{ borderBottom: '1px solid var(--hairline)' }}>
          {/* New Conversation Button */}
          <button
            onClick={() => { createNewChat(); if (window.innerWidth < 768) setSidebarOpen(false); }}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl btn-rose shadow-lg"
            style={{ boxShadow: '0 4px 20px var(--accent-glow)' }}
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4" />
              <span>New Conversation</span>
            </div>
            <kbd
              className="hidden sm:inline-block px-1.5 py-0.5 text-[9px] rounded font-mono"
              style={{ background: 'rgba(255,255,255,0.15)', color: 'rgba(245,240,238,0.7)' }}
            >
              Ctrl+K
            </kbd>
          </button>

          {/* Search input */}
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              placeholder="Search conversations…"
              value={localQuery}
              onChange={e => handleSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs focus:outline-none transition-all"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--input-border)',
                color: 'var(--text-primary)',
              }}
              onFocus={e => {
                (e.target as HTMLInputElement).style.borderColor = 'var(--input-focus-border)';
                (e.target as HTMLInputElement).style.boxShadow = '0 0 0 2px var(--input-focus-glow)';
              }}
              onBlur={e => {
                (e.target as HTMLInputElement).style.borderColor = 'var(--input-border)';
                (e.target as HTMLInputElement).style.boxShadow = 'none';
              }}
            />
            {localQuery && (
              <button
                onClick={() => handleSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Filter pills */}
          <div className="flex gap-1.5 flex-wrap">
            {filters.map(f => (
              <button
                key={f.key}
                onClick={() => handleFilterClick(f.key)}
                className={`filter-pill flex items-center gap-1 ${activeFilter === f.key ? 'active' : ''}`}
              >
                {f.icon}
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Conversations Scroll Area */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
          {isSearching && (
            <div className="py-6 flex flex-col items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin-rose" style={{ color: 'var(--accent-bright)' }} />
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Searching conversations & messages…</span>
            </div>
          )}

          {searchResults !== null && !isSearching && (
            <div className="space-y-1">
              {renderSectionLabel(localQuery ? `Search Results (${searchResults.length})` : `Filtered (${searchResults.length})`)}
              {searchResults.length === 0 ? (
                <div className="py-8 text-center">
                  <Search className="w-6 h-6 mx-auto mb-2 opacity-20" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No matches found</p>
                  <p className="text-[10px] mt-1" style={{ color: 'var(--text-muted)' }}>Try adjusting your keywords or filters</p>
                </div>
              ) : (
                searchResults.map(renderSearchHit)
              )}
            </div>
          )}

          {searchResults === null && (
            <>
              {/* Pinned */}
              {pinnedConvs.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2 flex items-center gap-1.5 mb-1">
                    <Pin className="w-3 h-3" style={{ color: 'var(--accent-bright)' }} />
                    <span className="text-[9px] font-semibold uppercase tracking-widest" style={{ color: 'var(--accent-bright)' }}>
                      Pinned
                    </span>
                  </div>
                  {pinnedConvs.map(renderConvItem)}
                </div>
              )}

              {todayConvs.length > 0 && (
                <div className="space-y-0.5">
                  {renderSectionLabel('Today')}
                  {todayConvs.map(renderConvItem)}
                </div>
              )}

              {yesterdayConvs.length > 0 && (
                <div className="space-y-0.5">
                  {renderSectionLabel('Yesterday')}
                  {yesterdayConvs.map(renderConvItem)}
                </div>
              )}

              {previous7Convs.length > 0 && (
                <div className="space-y-0.5">
                  {renderSectionLabel('Previous 7 Days')}
                  {previous7Convs.map(renderConvItem)}
                </div>
              )}

              {olderConvs.length > 0 && (
                <div className="space-y-0.5">
                  {renderSectionLabel('Older')}
                  {olderConvs.map(renderConvItem)}
                </div>
              )}

              {filteredConversations.length === 0 && (
                <div className="py-10 text-center">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-20" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No conversations found</p>
                </div>
              )}
            </>
          )}
        </div>


        {/* Footer */}
        <div
          className="p-3"
          style={{ borderTop: '1px solid var(--hairline)', background: 'rgba(13,2,4,0.4)' }}
        >
          {isAuthenticated && user ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={user.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${user.name}`}
                  alt={user.name}
                  className="w-8 h-8 rounded-full object-cover shrink-0"
                  style={{ border: '1px solid var(--border-accent)' }}
                />
                <div className="truncate">
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {user.name}
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {user.email}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5">
                {/* Command palette shortcut */}
                <button
                  onClick={onOpenCommandPalette}
                  className="btn-ghost p-1.5"
                  title="Search (Ctrl+K)"
                >
                  <Command className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={toggleTheme}
                  className="btn-ghost p-1.5"
                  title="Toggle theme"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>
                <button
                  onClick={onOpenSettings}
                  className="btn-ghost p-1.5"
                  title="Settings"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={logout}
                  className="btn-ghost p-1.5"
                  style={{ color: 'var(--rose-400)' }}
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={onOpenAuth}
              className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-center btn-rose"
            >
              Sign In / Create Account
            </button>
          )}
          <div className="mt-2.5 pt-2 text-[10px] text-center truncate" style={{ borderTop: '1px solid var(--hairline)', color: 'var(--text-muted)' }}>
            Owner:{' '}
            <a
              href="https://t2t13h1j-5173.inc1.devtunnels.ms/"
              target="_blank"
              rel="noreferrer"
              className="font-semibold hover:underline"
              style={{ color: 'var(--rose-300)' }}
            >
              Amirthavarshan.R
            </a>
          </div>
        </div>
      </aside>
    </>
  );
};
