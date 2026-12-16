import React, { useState } from 'react';
import {
  Menu,
  Globe,
  Volume2,
  VolumeX,
  Download,
  Sparkles,
  ChevronDown,
  Trash2,
  Check,
  Search,
  Loader2,
} from 'lucide-react';

import { useChatStore } from '../store/useChatStore.js';
import { API_ORIGIN } from '../services/api.js';
import type { ModelOption } from '../types/index.js';
import type { ConnectionStatus } from '../services/socketService.js';

const AVAILABLE_MODELS: ModelOption[] = [
  {
    id: 'minimaxai/minimax-m3.1-flash',
    name: 'MiniMax M3.1 Flash',
    provider: 'NVIDIA',
    badge: 'Ultra Fast',
    description: 'Fastest NVIDIA NIM model with web search, image & PPT generation',
  },
  {
    id: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    name: 'Nemotron 3.5 Lightning 30B',
    provider: 'NVIDIA',
    badge: 'Reasoning',
    description: 'NVIDIA NIM 30B reasoning model',
  },
  {
    id: 'mock-ai',
    name: 'JD Varshan Core',
    provider: 'Mock',
    badge: 'Fast & Free',
    description: 'Instant local responses, web search & document Q&A',
  },
  {
    id: 'claude-3-5-sonnet-20241022',
    name: 'Claude 3.5 Sonnet',
    provider: 'Anthropic',
    badge: 'Reasoning',
    description: 'Anthropic flagship model for elite coding and analysis',
  },
  {
    id: 'gpt-4o',
    name: 'GPT-4o Omnimodal',
    provider: 'OpenAI',
    badge: 'Multimodal',
    description: 'High-speed multimodal intelligence and reasoning',
  },
  {
    id: 'gemini-1.5-pro',
    name: 'Gemini 1.5 Pro',
    provider: 'Google',
    badge: '1M Context',
    description: 'Long-context processing and deep factual retrieval',
  },
];

interface HeaderProps {
  connStatus: ConnectionStatus;
  onOpenCommandPalette: () => void;
}

export const Header: React.FC<HeaderProps> = ({ connStatus, onOpenCommandPalette }) => {
  const {
    sidebarOpen,
    setSidebarOpen,
    selectedModel,
    setSelectedModel,
    webSearchEnabled,
    setWebSearchEnabled,
    autoTtsEnabled,
    setAutoTtsEnabled,
    activeConversationId,
    conversations,
    deleteConversation,
  } = useChatStore();

  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);

  const activeConv = conversations.find(c => c.id === activeConversationId);
  const currentModel = AVAILABLE_MODELS.find(m => m.id === selectedModel) || AVAILABLE_MODELS[0];

  const handleExport = (format: 'json' | 'markdown') => {
    if (!activeConversationId) return;
    window.open(`${API_ORIGIN}/api/conversations/${activeConversationId}/export?format=${format}`, '_blank');
    setExportDropdownOpen(false);
  };

  const connDotClass = connStatus === 'connected'
    ? 'connected'
    : connStatus === 'reconnecting'
      ? 'reconnecting'
      : 'offline';

  const connLabel = connStatus === 'connected'
    ? 'Live'
    : connStatus === 'reconnecting'
      ? 'Reconnecting…'
      : 'Offline';

  return (
    <header
      className="h-14 px-4 flex items-center justify-between z-20 shrink-0 select-none backdrop-blur-md"
      style={{
        background: 'rgba(26,5,8,0.88)',
        borderBottom: '1px solid var(--hairline)',
      }}
    >
      {/* Left: Sidebar toggle + Chat name + connection */}
      <div className="flex items-center gap-3 overflow-hidden">
        <button
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="btn-ghost p-2"
          title="Toggle Sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 truncate">
          <span
            className="font-display font-semibold text-sm truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            {activeConv ? activeConv.title : 'New Conversation'}
          </span>
          {activeConv?.pinned && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
              style={{ background: 'rgba(122,20,32,0.25)', color: 'var(--rose-200)', border: '1px solid var(--border-accent)' }}
            >
              Pinned
            </span>
          )}
        </div>

        {/* Connection status */}
        <div
          className="hidden md:flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid var(--hairline)' }}
          title={`WebSocket: ${connStatus}`}
        >
          {connStatus === 'reconnecting' ? (
            <Loader2 className="w-3 h-3 animate-spin-rose" style={{ color: '#f59e0b' }} />
          ) : (
            <span className={`conn-dot ${connDotClass}`} />
          )}
          <span style={{ color: 'var(--text-muted)' }}>{connLabel}</span>
        </div>
      </div>

      {/* Right: Controls */}
      <div className="flex items-center gap-1.5">
        {/* Cmd+K search */}
        <button
          onClick={onOpenCommandPalette}
          className="btn-ghost hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs"
          title="Search / Command palette (Ctrl+K)"
          style={{ border: '1px solid var(--hairline)' }}
        >
          <Search className="w-3.5 h-3.5" />
          <span style={{ color: 'var(--text-muted)' }}>Search</span>
          <kbd
            className="px-1 py-0.5 rounded text-[9px] font-mono"
            style={{ background: 'var(--bg-tertiary)', color: 'var(--text-muted)' }}
          >
            Ctrl+K
          </kbd>
        </button>

        {/* Model Selector */}
        <div className="relative">
          <button
            onClick={() => setModelDropdownOpen(v => !v)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
            style={{
              background: 'var(--input-bg)',
              border: '1px solid var(--input-border)',
              color: 'var(--text-secondary)',
            }}
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-bright)' }} />
            <span className="hidden sm:inline">{currentModel.name}</span>
            <span className="sm:hidden">{currentModel.provider}</span>
            <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
          </button>

          {modelDropdownOpen && (
            <div
              className="absolute right-0 mt-2 w-72 rounded-xl shadow-2xl py-2 z-50"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-accent)',
                boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
              }}
            >
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--text-muted)' }}>
                Select AI Model
              </div>
              <div>
                {AVAILABLE_MODELS.map(model => (
                  <button
                    key={model.id}
                    onClick={() => { setSelectedModel(model.id); setModelDropdownOpen(false); }}
                    className="w-full px-3 py-2.5 text-left flex items-start gap-3 transition-colors"
                    style={{
                      background: selectedModel === model.id ? 'rgba(122,20,32,0.18)' : 'transparent',
                      borderLeft: selectedModel === model.id ? '2px solid var(--accent-bright)' : '2px solid transparent',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(122,20,32,0.10)')}
                    onMouseLeave={e => (e.currentTarget.style.background = selectedModel === model.id ? 'rgba(122,20,32,0.18)' : 'transparent')}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{model.name}</span>
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded-full"
                          style={{ background: 'rgba(122,20,32,0.25)', color: 'var(--rose-200)', border: '1px solid var(--border-accent)' }}
                        >
                          {model.badge}
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>{model.description}</p>
                    </div>
                    {selectedModel === model.id && (
                      <Check className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-bright)' }} />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Web Search Toggle */}
        <button
          onClick={() => setWebSearchEnabled(!webSearchEnabled)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all"
          style={{
            background: webSearchEnabled ? 'rgba(122,20,32,0.20)' : 'var(--input-bg)',
            border: webSearchEnabled ? '1px solid var(--border-accent)' : '1px solid var(--input-border)',
            color: webSearchEnabled ? 'var(--rose-200)' : 'var(--text-muted)',
            boxShadow: webSearchEnabled ? '0 0 12px var(--accent-glow-sm)' : 'none',
          }}
          title={webSearchEnabled ? 'Web Search: ON' : 'Web Search: OFF'}
        >
          <Globe className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Web Search</span>
        </button>

        {/* TTS Toggle */}
        <button
          onClick={() => setAutoTtsEnabled(!autoTtsEnabled)}
          className="p-1.5 rounded-lg border transition-colors"
          style={{
            background: autoTtsEnabled ? 'rgba(122,20,32,0.20)' : 'var(--input-bg)',
            border: autoTtsEnabled ? '1px solid var(--border-accent)' : '1px solid var(--input-border)',
            color: autoTtsEnabled ? 'var(--rose-200)' : 'var(--text-muted)',
          }}
          title={autoTtsEnabled ? 'Auto-TTS: ON' : 'Auto-TTS: OFF'}
        >
          {autoTtsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {/* Export */}
        {activeConv && (
          <div className="relative">
            <button
              onClick={() => setExportDropdownOpen(v => !v)}
              className="p-1.5 rounded-lg border transition-colors"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--input-border)',
                color: 'var(--text-muted)',
              }}
              title="Export Conversation"
            >
              <Download className="w-4 h-4" />
            </button>
            {exportDropdownOpen && (
              <div
                className="absolute right-0 mt-2 w-44 rounded-xl py-1 z-50"
                style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-accent)', boxShadow: '0 10px 40px rgba(0,0,0,0.4)' }}
              >
                <button
                  onClick={() => handleExport('markdown')}
                  className="w-full text-left px-3 py-1.5 text-xs transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(122,20,32,0.12)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  Export Markdown (.md)
                </button>
                <button
                  onClick={() => handleExport('json')}
                  className="w-full text-left px-3 py-1.5 text-xs transition-colors"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(122,20,32,0.12)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                >
                  Export JSON (.json)
                </button>
              </div>
            )}
          </div>
        )}

        {/* Delete Chat */}
        {activeConv && (
          <button
            onClick={() => { if (confirm('Delete this conversation?')) deleteConversation(activeConv.id); }}
            className="p-1.5 rounded-lg transition-colors btn-ghost"
            style={{ color: 'var(--text-muted)' }}
            title="Delete conversation"
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--rose-400)'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)'; }}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Decorative horizontal hairline with center diamond */}
      <div className="flourish-divider absolute bottom-0 left-0 right-0 pointer-events-none">
        <span className="flourish-diamond" />
      </div>
    </header>
  );
};
