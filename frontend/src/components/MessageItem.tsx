import React, { useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  RotateCw,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  Trash2,
  ExternalLink,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  FileCode,
  Globe,
  Pause,
  Play,
  Download,
  Presentation,
} from 'lucide-react';
import { CodeBlock } from './CodeBlock.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useChatStore } from '../store/useChatStore.js';
import { API_ORIGIN } from '../services/api.js';
import type { Message, Attachment, Citation } from '../types/index.js';

interface MessageItemProps {
  message: Message;
  isStreaming?: boolean;
}

const TTS_SPEEDS = [0.75, 1.0, 1.25, 1.5] as const;
type TTSSpeed = typeof TTS_SPEEDS[number];

export const MessageItem: React.FC<MessageItemProps> = ({ message, isStreaming = false }) => {
  const { user } = useAuthStore();
  const { regenerateMessage, updateMessageFeedback, deleteMessage } = useChatStore();

  const [copied, setCopied] = useState(false);
  const [isPlayingTTS, setIsPlayingTTS] = useState(false);
  const [ttsSpeed, setTtsSpeed] = useState<TTSSpeed>(1.0);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /**/ }
  };

  const handleTTS = (speed?: TTSSpeed) => {
    const spd = speed ?? ttsSpeed;
    if (!('speechSynthesis' in window)) return;

    if (isPlayingTTS) {
      window.speechSynthesis.cancel();
      setIsPlayingTTS(false);
      return;
    }

    window.speechSynthesis.cancel();
    const cleanText = message.content
      .replace(/```[\s\S]*?```/g, 'Code block.')
      .replace(/[#*_`>~]/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = spd;
    utterance.onend = () => setIsPlayingTTS(false);
    utterance.onerror = () => setIsPlayingTTS(false);
    utteranceRef.current = utterance;
    setIsPlayingTTS(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSpeedChange = (s: TTSSpeed) => {
    setTtsSpeed(s);
    setShowSpeedMenu(false);
    if (isPlayingTTS) {
      // Restart at new speed
      handleTTS(s);
    }
  };

  const handleFeedback = (type: 'like' | 'dislike') => {
    const next = message.feedback === type ? null : type;
    updateMessageFeedback(message.id, next);
  };

  const renderFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <ImageIcon className="w-4 h-4" style={{ color: '#4ade80' }} />;
    if (fileType.includes('pdf')) return <FileText className="w-4 h-4" style={{ color: 'var(--rose-300)' }} />;
    if (fileType.includes('csv') || fileType.includes('sheet')) return <FileSpreadsheet className="w-4 h-4" style={{ color: '#4ade80' }} />;
    return <FileCode className="w-4 h-4" style={{ color: 'var(--rose-200)' }} />;
  };

  // Render a stored audio attachment as a voice bubble
  const renderVoiceBubble = (att: Attachment) => {
    const isAudio = att.file_type.startsWith('audio/');
    if (!isAudio) return null;
    return (
      <div key={att.file_url} className="voice-bubble">
        <button
          onClick={() => {
            const audio = new Audio(att.file_url);
            audio.play();
          }}
          className="btn-ghost p-1 shrink-0"
          style={{ color: 'var(--rose-300)' }}
          title="Play voice message"
        >
          <Play className="w-4 h-4" />
        </button>
        <div className="flex-1">
          {/* Static waveform representation */}
          <div className="waveform-track">
            {Array.from({ length: 20 }).map((_, i) => {
              const h = 4 + Math.sin(i * 0.8) * 10 + Math.random() * 6;
              return (
                <div
                  key={i}
                  className="waveform-bar"
                  style={{ height: Math.max(3, h) }}
                />
              );
            })}
          </div>
          {att.extracted_text && (
            <p className="text-[10px] mt-1 leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
              "{att.extracted_text}"
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`group w-full py-5 px-4 md:px-6 transition-colors ${
        isUser ? '' : ''
      }`}
      style={
        isUser
          ? { background: 'transparent' }
          : { background: 'rgba(13,2,4,0.45)', borderTop: '1px solid var(--hairline)', borderBottom: '1px solid var(--hairline)' }
      }
    >
      <div className="max-w-4xl mx-auto flex items-start gap-3 md:gap-4">
        {/* Avatar */}
        {isUser ? (
          <img
            src={user?.avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${user?.name || 'User'}`}
            alt="User"
            className="w-8 h-8 rounded-full object-cover shrink-0 mt-0.5"
            style={{ border: '1px solid var(--border-accent)' }}
          />
        ) : (
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
            style={{
              background: 'linear-gradient(135deg, var(--rose-700), var(--rose-500))',
              boxShadow: '0 0 12px var(--accent-glow)',
            }}
          >
            <span className="font-display font-bold text-[11px]" style={{ color: '#f5f0ee' }}>JV</span>
          </div>
        )}

        {/* Message Body */}
        <div className="flex-1 min-w-0">
          {/* Sender + Time */}
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {isUser ? (user?.name || 'You') : 'JD Varshan AI'}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          {/* Voice bubbles for audio attachments */}
          {message.attachments?.some(a => a.file_type.startsWith('audio/')) && (
            <div className="flex flex-wrap gap-2 mb-3">
              {message.attachments.filter(a => a.file_type.startsWith('audio/')).map(att => renderVoiceBubble(att))}
            </div>
          )}

          {/* Non-audio Attachments */}
          {message.attachments && message.attachments.filter(a => !a.file_type.startsWith('audio/')).length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {message.attachments
                .filter(a => !a.file_type.startsWith('audio/'))
                .map((att: Attachment, i: number) => (
                  <a
                    key={i}
                    href={att.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-colors"
                    style={{
                      background: 'var(--glass-card)',
                      border: '1px solid var(--hairline)',
                      color: 'var(--text-secondary)',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.borderColor = 'var(--border-accent)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.borderColor = 'var(--hairline)'; }}
                  >
                    {renderFileIcon(att.file_type)}
                    <span className="truncate max-w-[200px]">{att.file_name}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      ({(att.file_size / 1024).toFixed(0)} KB)
                    </span>
                  </a>
                ))}
            </div>
          )}

          {/* User bubble or assistant prose */}
          {isUser ? (
            <div
              className="msg-user inline-block max-w-[85%] text-sm leading-relaxed"
            >
              {message.content}
            </div>
          ) : (
            <div className="text-sm leading-relaxed overflow-hidden break-words prose-rose">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ node, inline, className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || '');
                    return !inline ? (
                      <CodeBlock
                        language={match ? match[1] : 'text'}
                        value={String(children).replace(/\n$/, '')}
                      />
                    ) : (
                      <code
                        className="px-1.5 py-0.5 rounded font-mono text-[13px]"
                        style={{ background: 'rgba(92,15,22,0.30)', border: '1px solid var(--hairline-accent)', color: 'var(--rose-200)' }}
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  },
                  table({ children }) {
                    return (
                      <div className="my-3 overflow-x-auto rounded-lg" style={{ border: '1px solid var(--hairline)' }}>
                        <table className="min-w-full divide-y text-left text-xs" style={{ borderColor: 'var(--hairline)' }}>
                          {children}
                        </table>
                      </div>
                    );
                  },
                  thead({ children }) {
                    return <thead style={{ background: 'rgba(122,20,32,0.15)', color: 'var(--text-secondary)' }}>{children}</thead>;
                  },
                  th({ children }) {
                    return <th className="px-3 py-2 font-semibold">{children}</th>;
                  },
                  td({ children }) {
                    return <td className="px-3 py-2" style={{ borderTop: '1px solid var(--hairline)', color: 'var(--text-secondary)' }}>{children}</td>;
                  },
                  blockquote({ children }) {
                    return (
                      <blockquote
                        className="pl-3 my-2 italic"
                        style={{ borderLeft: '3px solid var(--accent-bright)', color: 'var(--text-muted)' }}
                      >
                        {children}
                      </blockquote>
                    );
                  },
                  img({ src, alt }) {
                    const resolvedSrc = src && src.startsWith('/uploads/') ? `${API_ORIGIN}${src}` : src;
                    return (
                      <div className="my-3 rounded-xl overflow-hidden max-w-md" style={{ border: '1px solid var(--hairline-accent)', background: 'rgba(20,7,13,0.65)' }}>
                        <img
                          src={resolvedSrc}
                          alt={alt || 'Generated image'}
                          className="w-full h-auto max-h-96 object-cover block"
                          loading="lazy"
                        />
                        {resolvedSrc && (
                          <div className="flex items-center justify-between px-3 py-2 text-xs" style={{ borderTop: '1px solid var(--hairline)' }}>
                            <span className="truncate mr-2" style={{ color: 'var(--text-muted)' }}>{alt || 'Generated Image'}</span>
                            <a
                              href={resolvedSrc}
                              download
                              className="inline-flex items-center gap-1.5 font-medium shrink-0 px-2.5 py-1 rounded-lg transition-colors"
                              style={{ background: 'rgba(244,63,94,0.16)', color: 'var(--rose-200)', border: '1px solid var(--hairline-accent)' }}
                            >
                              <Download className="w-3.5 h-3.5" />
                              Download
                            </a>
                          </div>
                        )}
                      </div>
                    );
                  },
                  a({ href, children }) {
                    const resolvedHref = href && href.startsWith('/uploads/') ? `${API_ORIGIN}${href}` : href;
                    if (resolvedHref && resolvedHref.toLowerCase().endsWith('.pptx')) {
                      const fileName = resolvedHref.split('/').pop() || 'presentation.pptx';
                      return (
                        <a
                          href={resolvedHref}
                          download={fileName}
                          className="my-2 flex items-center justify-between gap-3 px-4 py-3 rounded-xl no-underline transition-all max-w-md"
                          style={{
                            background: 'rgba(92,15,22,0.28)',
                            border: '1px solid var(--hairline-accent)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 rounded-lg shrink-0" style={{ background: 'rgba(244,63,94,0.2)', color: 'var(--rose-300)' }}>
                              <Presentation className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{children}</div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>{fileName} · PowerPoint Deck</div>
                            </div>
                          </div>
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg shrink-0"
                            style={{ background: 'var(--accent-bright)', color: '#fff' }}
                          >
                            <Download className="w-3.5 h-3.5" />
                            Download
                          </span>
                        </a>
                      );
                    }
                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2 inline-flex items-center gap-1"
                        style={{ color: 'var(--rose-300)' }}
                      >
                        {children}
                        <ExternalLink className="w-3 h-3 inline" />
                      </a>
                    );
                  },
                  ul({ children }) { return <ul className="list-disc list-inside my-2 space-y-1">{children}</ul>; },
                  ol({ children }) { return <ol className="list-decimal list-inside my-2 space-y-1">{children}</ol>; },
                  h1({ children }) { return <h1 className="font-display text-xl font-bold mt-4 mb-2" style={{ color: 'var(--text-primary)' }}>{children}</h1>; },
                  h2({ children }) { return <h2 className="font-display text-lg font-semibold mt-3 mb-1.5" style={{ color: 'var(--text-primary)' }}>{children}</h2>; },
                  h3({ children }) { return <h3 className="font-display text-base font-semibold mt-2 mb-1" style={{ color: 'var(--text-secondary)' }}>{children}</h3>; },
                }}
              >
                {message.content}
              </ReactMarkdown>

              {/* Blinking cursor while streaming */}
              {isStreaming && <span className="animate-cursor" />}
            </div>
          )}

          {/* Web Citations */}
          {message.citations && message.citations.length > 0 && (
            <div className="mt-4 pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                <Globe className="w-3.5 h-3.5" style={{ color: 'var(--accent-bright)' }} />
                <span>Sources</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {message.citations.map((c: Citation, idx: number) => {
                  let hostname = '';
                  try { hostname = new URL(c.url).hostname; } catch { hostname = c.url; }
                  return (
                    <a
                      key={idx}
                      href={c.url}
                      target="_blank"
                      rel="noreferrer"
                      className="search-result-card flex flex-col gap-1 text-xs"
                    >
                      <div className="flex items-center justify-between" style={{ color: 'var(--accent-bright)' }}>
                        <span className="truncate text-[10px] font-medium">{hostname}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      </div>
                      <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{c.title}</div>
                      <p className="text-[11px] line-clamp-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>{c.snippet}</p>
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action Toolbar */}
          {!isStreaming && (
            <div className="flex items-center gap-1 mt-3 pt-1" style={{ color: 'var(--text-muted)' }}>
              <button
                onClick={handleCopy}
                className="btn-ghost p-1.5 text-xs"
                title="Copy content"
              >
                {copied ? <Check className="w-3.5 h-3.5" style={{ color: '#4ade80' }} /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {!isUser && (
                <>
                  {/* TTS play/pause + speed control */}
                  <div className="flex items-center">
                    <button
                      onClick={() => handleTTS()}
                      className="btn-ghost p-1.5"
                      style={{ color: isPlayingTTS ? 'var(--accent-bright)' : undefined }}
                      title="Read aloud"
                    >
                      {isPlayingTTS ? <Pause className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>

                    {/* Speed control pill */}
                    <div className="relative">
                      <button
                        onClick={() => setShowSpeedMenu(v => !v)}
                        className="btn-ghost px-1.5 py-0.5 text-[10px] font-mono rounded-full"
                        title="TTS speed"
                        style={{ border: '1px solid var(--hairline)' }}
                      >
                        {ttsSpeed}x
                      </button>
                      {showSpeedMenu && (
                        <div
                          className="absolute bottom-full mb-1 left-0 rounded-lg py-1 z-10"
                          style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-accent)', boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}
                        >
                          {TTS_SPEEDS.map(s => (
                            <button
                              key={s}
                              onClick={() => handleSpeedChange(s)}
                              className="block w-full px-3 py-1 text-[11px] text-left font-mono"
                              style={{
                                background: ttsSpeed === s ? 'rgba(122,20,32,0.18)' : 'transparent',
                                color: ttsSpeed === s ? 'var(--rose-200)' : 'var(--text-secondary)',
                              }}
                            >
                              {s}x
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => regenerateMessage(message.id)}
                    className="btn-ghost p-1.5"
                    title="Regenerate"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleFeedback('like')}
                    className="btn-ghost p-1.5"
                    style={{ color: message.feedback === 'like' ? '#4ade80' : undefined }}
                    title="Helpful"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={() => handleFeedback('dislike')}
                    className="btn-ghost p-1.5"
                    style={{ color: message.feedback === 'dislike' ? 'var(--rose-300)' : undefined }}
                    title="Not helpful"
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                onClick={() => deleteMessage(message.id)}
                className="btn-ghost p-1.5 ml-auto"
                title="Delete message"
                onMouseEnter={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--rose-400)')}
                onMouseLeave={e => ((e.currentTarget as HTMLButtonElement).style.color = 'var(--text-muted)')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
