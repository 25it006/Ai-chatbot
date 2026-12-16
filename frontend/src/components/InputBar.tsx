import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ArrowUp,
  Paperclip,
  Mic,
  Square,
  X,
  FileText,
  Image as ImageIcon,
  Loader2,
  FileCode,
  FileSpreadsheet,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore.js';
import { api } from '../services/api.js';
import { VoiceWaveform } from './VoiceWaveform.js';

type MicError = 'denied' | 'unsupported' | null;

const VOICE_COMMANDS: Array<{ trigger: RegExp; action: string }> = [
  { trigger: /^new\s+chat$/i, action: 'new_chat' },
  { trigger: /^search\s+for\s+(.+)$/i, action: 'search' },
  { trigger: /^read\s+that\s+back/i, action: 'read_back' },
];

export const InputBar: React.FC = () => {
  const {
    sendMessage,
    isStreaming,
    stopStreaming,
    attachments,
    addAttachment,
    removeAttachment,
    isUploading,
    setIsUploading,
    createNewChat,
  } = useChatStore();

  const [input, setInput] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [micError, setMicError] = useState<MicError>(null);
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const finalTranscriptRef = useRef('');

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const sh = textareaRef.current.scrollHeight;
      textareaRef.current.style.height = `${Math.min(sh, 180)}px`;
    }
  }, [input]);

  // Web Speech API setup
  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;

    const recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let interim = '';
      let final = finalTranscriptRef.current;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          final += result[0].transcript + ' ';
          // Try to detect language from result (Chrome puts it in result[0].lang sometimes)
          if (result[0].lang) setDetectedLang(result[0].lang);
        } else {
          interim += result[0].transcript;
        }
      }
      finalTranscriptRef.current = final;
      setInterimTranscript(interim);
      setInput(final + interim);
    };

    recognition.onerror = (event: any) => {
      if (event.error === 'not-allowed' || event.error === 'permission-denied') {
        setMicError('denied');
      }
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
      setInterimTranscript('');
      // Check for voice commands on final transcript
      const cmd = finalTranscriptRef.current.trim();
      for (const vc of VOICE_COMMANDS) {
        const match = cmd.match(vc.trigger);
        if (match) {
          if (vc.action === 'new_chat') {
            createNewChat();
            finalTranscriptRef.current = '';
            setInput('');
          }
          // 'search' and 'read_back' handled naturally via input
          break;
        }
      }
    };

    recognitionRef.current = recognition;
  }, [createNewChat]);

  const toggleRecording = useCallback(async () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setMicError('unsupported');
      return;
    }

    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
      return;
    }

    // Request mic permission explicitly for better error messages
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err: any) {
      setMicError('denied');
      return;
    }

    setMicError(null);
    finalTranscriptRef.current = input.trim() ? input.trim() + ' ' : '';
    setInterimTranscript('');

    try {
      // Auto-detect language
      if (recognitionRef.current) {
        recognitionRef.current.lang = navigator.language || 'en-US';
      }
      recognitionRef.current?.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  }, [isRecording, input]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    const file = files[0];

    // If it's an audio file, offer to transcribe
    if (file.type.startsWith('audio/')) {
      try {
        setIsUploading(true);
        const result = await api.transcribeAudio(file);
        setInput(prev => (prev.trim() ? prev.trim() + ' ' : '') + result.transcription);
      } catch (err: any) {
        alert(`Audio transcription failed: ${err.message}`);
      } finally {
        setIsUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
      return;
    }

    try {
      setIsUploading(true);
      const attachment = await api.uploadFile(file);
      addAttachment(attachment);
    } catch (err: any) {
      alert(err.message || 'File upload failed');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) { stopStreaming(); return; }

    const trimmed = input.trim();
    if (!trimmed && attachments.length === 0) return;

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }

    sendMessage(trimmed);
    setInput('');
    finalTranscriptRef.current = '';
    setInterimTranscript('');
    setDetectedLang(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const renderFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <ImageIcon className="w-3.5 h-3.5" style={{ color: '#4ade80' }} />;
    if (fileType.includes('pdf')) return <FileText className="w-3.5 h-3.5" style={{ color: 'var(--rose-300)' }} />;
    if (fileType.includes('csv') || fileType.includes('sheet')) return <FileSpreadsheet className="w-3.5 h-3.5" style={{ color: '#4ade80' }} />;
    return <FileCode className="w-3.5 h-3.5" style={{ color: 'var(--rose-200)' }} />;
  };

  const canSend = (input.trim().length > 0 || attachments.length > 0) && !isUploading;

  return (
    <div
      className="w-full p-3 md:p-4 backdrop-blur-md"
      style={{ background: 'rgba(13,2,4,0.90)', borderTop: '1px solid var(--hairline)' }}
    >
      <div className="max-w-4xl mx-auto space-y-2">
        {/* Mic permission error banner */}
        {micError && (
          <div
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs"
            style={{
              background: 'rgba(92,15,22,0.25)',
              border: '1px solid var(--border-accent)',
              color: 'var(--rose-200)',
            }}
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="flex-1">
              {micError === 'unsupported'
                ? 'Voice input is not supported in this browser. Try Chrome, Edge, or Safari.'
                : 'Microphone access was denied. '}
            </span>
            {micError === 'denied' && (
              <a
                href="https://support.google.com/chrome/answer/2693767"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline font-medium"
                style={{ color: 'var(--rose-100)' }}
              >
                How to enable <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button onClick={() => setMicError(null)} className="btn-ghost p-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attachment Chips */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs"
                style={{
                  background: 'var(--glass-card)',
                  border: '1px solid var(--hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                {renderFileIcon(att.file_type)}
                <span className="truncate max-w-[160px]">{att.file_name}</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(idx)}
                  className="p-0.5 hover:text-rose-400 transition-colors"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Streaming transcription interim indicator */}
        {isRecording && interimTranscript && (
          <div
            className="text-xs px-3 py-1 rounded-lg italic"
            style={{ color: 'var(--text-muted)', background: 'rgba(122,20,32,0.08)' }}
          >
            <span style={{ color: 'var(--rose-200)' }}>Listening: </span>
            {interimTranscript}
            <span className="animate-cursor" style={{ marginLeft: 4 }} />
          </div>
        )}

        {/* Detected language tag */}
        {detectedLang && (
          <div className="flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            <Mic className="w-3 h-3" />
            <span>Detected: <strong style={{ color: 'var(--rose-200)' }}>{detectedLang}</strong></span>
          </div>
        )}

        {/* Main Input Form */}
        <form onSubmit={handleSubmit} className="input-pill flex items-end p-2 gap-1">
          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileUpload}
            className="hidden"
            accept="image/*,.pdf,.docx,.csv,.txt,.md,audio/*"
          />

          {/* Attach */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="btn-ghost p-2 shrink-0 disabled:opacity-40"
            title="Attach file, image, or audio"
          >
            {isUploading
              ? <Loader2 className="w-4 h-4 animate-spin-rose" style={{ color: 'var(--accent-bright)' }} />
              : <Paperclip className="w-4 h-4" />
            }
          </button>

          {/* Voice Mic button — waveform when recording */}
          <button
            type="button"
            onClick={toggleRecording}
            className="p-2 rounded-xl shrink-0 transition-all relative"
            style={
              isRecording
                ? {
                  background: 'rgba(92,15,22,0.30)',
                  border: '1px solid var(--border-accent)',
                  color: 'var(--rose-300)',
                }
                : {
                  color: 'var(--text-muted)',
                }
            }
            title={isRecording ? 'Listening… click to stop' : 'Start voice input (hold mic)'}
          >
            {isRecording ? (
              <VoiceWaveform bars={5} maxHeight={18} barWidth={3} gap={2} />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          {/* Textarea */}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isRecording
                ? 'Listening… speak now'
                : 'Message JD Varshan… (Shift+Enter for newline)'
            }
            rows={1}
            className="flex-1 bg-transparent px-3 py-1.5 text-sm focus:outline-none resize-none max-h-48 leading-relaxed"
            style={{
              color: 'var(--text-primary)',
              caretColor: 'var(--accent-bright)',
            }}
            style-placeholder-muted="true"
          />

          {/* Send / Stop */}
          <button
            type="submit"
            disabled={!canSend && !isStreaming}
            className="p-2.5 rounded-xl text-sm font-medium transition-all shrink-0 ml-1 disabled:opacity-40"
            style={
              isStreaming
                ? { background: 'var(--rose-600)', color: '#f5f0ee', boxShadow: '0 4px 14px var(--accent-glow)' }
                : { background: 'linear-gradient(135deg, var(--rose-700), var(--rose-500))', color: '#f5f0ee', boxShadow: canSend ? '0 4px 14px var(--accent-glow)' : 'none' }
            }
            title={isStreaming ? 'Stop generation' : 'Send message'}
          >
            {isStreaming
              ? <Square className="w-4 h-4 fill-current" />
              : <ArrowUp className="w-4 h-4 stroke-[2.5]" />
            }
          </button>
        </form>

        {/* Hint row */}
        <div
          className="flex items-center justify-between text-[10px] px-2"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>JD Varshan can make mistakes — verify critical facts.</span>
          <span className="hidden sm:inline flex items-center gap-2">
            {isRecording && (
              <span style={{ color: 'var(--rose-300)' }} className="animate-pulse">● Recording</span>
            )}
            <span>Enter to send · Shift+Enter for newline</span>
          </span>
        </div>
      </div>
    </div>
  );
};
