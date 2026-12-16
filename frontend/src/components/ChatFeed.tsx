import React, { useEffect, useRef } from 'react';
import { Globe, FileText, Code, Lightbulb, Loader2 } from 'lucide-react';
import { MessageItem } from './MessageItem.js';
import { useChatStore } from '../store/useChatStore.js';

// Map tool status strings to emoji + label chips
function parseStatusChip(status: string | null): { emoji: string; label: string } | null {
  if (!status) return null;
  if (status.includes('web') || status.includes('search')) return { emoji: '🔎', label: 'Searching the web…' };
  if (status.includes('document') || status.includes('file') || status.includes('pdf')) return { emoji: '📄', label: 'Reading document…' };
  if (status.includes('audio') || status.includes('transcrib')) return { emoji: '🎙️', label: 'Transcribing audio…' };
  if (status.includes('image') || status.includes('vision')) return { emoji: '🖼️', label: 'Analyzing image…' };
  return { emoji: '⚙️', label: status };
}

export const ChatFeed: React.FC = () => {
  const {
    messages,
    isStreaming,
    streamingContent,
    streamingCitations,
    streamingToolStatus,
    activeConversationId,
    sendMessage,
    isLoadingMessages,
  } = useChatStore();

  const scrollRef = useRef<HTMLDivElement>(null);


  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingContent, streamingToolStatus]);

  // Announce tool status to screen readers via ARIA live region
  useEffect(() => {
    const region = document.getElementById('live-status-region') as HTMLDivElement | null;
    if (region && streamingToolStatus) {
      const chip = parseStatusChip(streamingToolStatus);
      region.textContent = chip ? `${chip.emoji} ${chip.label}` : streamingToolStatus;
    }
  }, [streamingToolStatus]);

  // Announce streaming done
  useEffect(() => {
    if (!isStreaming) {
      const region = document.getElementById('live-status-region') as HTMLDivElement | null;
      if (region) region.textContent = '';
    }
  }, [isStreaming]);

  const promptSuggestions = [
    {
      icon: <Globe className="w-4 h-4" style={{ color: 'var(--rose-300)' }} />,
      title: 'Search Latest News',
      desc: 'Live AI & tech breakthroughs this week',
      prompt: 'Search and summarize the latest announcements in generative AI and autonomous agents for this week.',
    },
    {
      icon: <Code className="w-4 h-4" style={{ color: '#4ade80' }} />,
      title: 'Write TypeScript Function',
      desc: 'Production-grade async service pipeline',
      prompt: 'Write a production-grade TypeScript caching layer with automatic fallback and strict typing.',
    },
    {
      icon: <FileText className="w-4 h-4" style={{ color: '#fb923c' }} />,
      title: 'Document Analysis',
      desc: 'Extract key takeaways and metrics',
      prompt: 'What are the best practices for structuring multi-page PDF document retrieval in RAG systems?',
    },
    {
      icon: <Lightbulb className="w-4 h-4" style={{ color: '#a78bfa' }} />,
      title: 'System Architecture',
      desc: 'Design resilient microservice stacks',
      prompt: 'Design a resilient architecture for handling millions of concurrent Server-Sent Events (SSE) connections.',
    },
  ];

  if (isLoadingMessages) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin-rose" style={{ color: 'var(--accent-bright)' }} />
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Loading conversation…</span>
      </div>
    );
  }

  const isEmpty = messages.length === 0 && !isStreaming;
  const statusChip = parseStatusChip(streamingToolStatus);

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto overflow-x-hidden relative">
      {isEmpty ? (
        /* ── Welcome / Empty State ── */
        <div
          className="min-h-full flex flex-col items-center justify-center p-6 text-center max-w-2xl mx-auto select-none"
        >
          {/* Glowing JV Emblem */}
          <div className="relative mb-8">
            <div
              className="absolute inset-0 rounded-3xl blur-3xl animate-pulse"
              style={{ background: 'rgba(122,20,32,0.35)' }}
            />
            <div
              className="relative w-20 h-20 rounded-2xl flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, var(--rose-800), var(--rose-600), var(--rose-500))',
                boxShadow: '0 0 40px var(--accent-glow), 0 0 0 1px var(--hairline-accent)',
              }}
            >
              {/* Decorative corner brackets on emblem */}
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M8 2 L2 2 L2 8" stroke="rgba(245,240,238,0.3)" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M72 2 L78 2 L78 8" stroke="rgba(245,240,238,0.3)" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M8 78 L2 78 L2 72" stroke="rgba(245,240,238,0.3)" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M72 78 L78 78 L78 72" stroke="rgba(245,240,238,0.3)" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
              <span className="font-display font-bold text-3xl" style={{ color: '#f5f0ee', letterSpacing: '-0.04em' }}>
                JV
              </span>
            </div>
          </div>

          {/* Headline — Playfair Display */}
          <h1 className="font-display text-3xl md:text-4xl font-bold mb-2" style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            How can{' '}
            <span
              className="font-display italic"
              style={{ color: 'var(--rose-300)' }}
            >
              JD Varshan
            </span>{' '}
            assist you?
          </h1>

          {/* Hairline divider */}
          <div className="w-32 mx-auto my-4" style={{ height: 1, background: 'var(--hairline-accent)' }} />

          <p className="text-sm max-w-md mb-10 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Created by <span style={{ color: 'var(--rose-300)', fontWeight: 600 }}>Amirthavarshan.R</span> · Conversational AI with advanced live web research, image &amp; PPT generation, and real-time voice interaction.
          </p>

          {/* Quick Prompt Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
            {promptSuggestions.map((item, idx) => (
              <button
                key={idx}
                onClick={() => sendMessage(item.prompt)}
                className="p-4 rounded-xl text-left transition-all duration-150 group corner-frame"
                style={{
                  background: 'var(--glass-card)',
                  border: '1px solid var(--hairline)',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLButtonElement).style.background = 'rgba(122,20,32,0.12)';
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-accent)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLButtonElement).style.background = 'var(--glass-card)';
                  (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--hairline)';
                }}
              >
                <div className="flex items-center gap-2.5 mb-2">
                  <div
                    className="p-1.5 rounded-lg"
                    style={{ background: 'rgba(255,255,255,0.04)' }}
                  >
                    {item.icon}
                  </div>
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                  {item.desc}
                </p>
              </button>
            ))}
          </div>
        </div>
      ) : (
        /* ── Message List ── */
        <div className="flex flex-col">
          {messages.map(message => (
            <MessageItem key={message.id} message={message} />
          ))}

          {/* Streaming Assistant Response */}
          {isStreaming && (
            <div
              className="w-full py-5 px-4 md:px-6 backdrop-blur-sm"
              style={{ background: 'rgba(13,2,4,0.50)', borderTop: '1px solid var(--hairline)', borderBottom: '1px solid var(--hairline)' }}
            >
              <div className="max-w-4xl mx-auto flex items-start gap-3 md:gap-4">
                {/* AI Avatar */}
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                  style={{
                    background: 'linear-gradient(135deg, var(--rose-700), var(--rose-500))',
                    boxShadow: '0 0 12px var(--accent-glow)',
                  }}
                >
                  <span className="font-display font-bold text-[11px]" style={{ color: '#f5f0ee' }}>JV</span>
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>JD Varshan AI</span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>composing…</span>
                  </div>

                  {/* Live Status Chip */}
                  {statusChip && (
                    <div className="status-chip mb-3" role="status" aria-live="polite">
                      <Loader2 className="w-3 h-3 animate-spin-rose" />
                      <span>{statusChip.emoji} {statusChip.label}</span>
                    </div>
                  )}

                  {/* Streaming content */}
                  {streamingContent && (
                    <MessageItem
                      message={{
                        id: 'streaming-temp',
                        conversation_id: activeConversationId || '',
                        role: 'assistant',
                        content: streamingContent,
                        citations: streamingCitations,
                        created_at: new Date().toISOString(),
                      }}
                      isStreaming={true}
                    />
                  )}

                  {/* "Thinking" indicator when no content yet */}
                  {!streamingContent && !statusChip && (
                    <div className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin-rose" />
                      <span className="text-xs">Thinking…</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
