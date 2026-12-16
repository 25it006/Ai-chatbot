import axios from 'axios';
import { config } from '../../config/index.js';
import type { AIProvider, ChatStreamOptions } from '../../types/index.js';

export class GeminiProvider implements AIProvider {
  name = 'Google Gemini';

  public async streamChat(options: ChatStreamOptions): Promise<string> {
    const { messages, model, systemPrompt, customApiKey, onToken, onComplete, onError } = options;
    const apiKey = customApiKey || config.ai.geminiApiKey;

    if (!apiKey) {
      throw new Error('Google Gemini API Key is missing. Please set GEMINI_API_KEY in .env or provide it in Settings.');
    }

    const geminiModel = model || 'gemini-1.5-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const contents = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => {
        let text = m.content;
        if (m.attachments && m.attachments.length > 0) {
          const docNotes = m.attachments
            .filter(a => a.extracted_text)
            .map(a => `\n\n[Attached File: ${a.file_name}]\n${a.extracted_text}\n`)
            .join('');
          text += docNotes;
        }
        return {
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text }],
        };
      });

    try {
      const response = await axios.post(
        endpoint,
        {
          contents,
          systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          responseType: 'stream',
          timeout: 45000,
        }
      );

      let accumulatedText = '';

      return new Promise<string>((resolve, reject) => {
        let buffer = '';

        response.data.on('data', async (chunk: Buffer) => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed.startsWith('data: ')) {
              const dataStr = trimmed.slice(6).trim();
              try {
                const parsed = JSON.parse(dataStr);
                const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
                if (text) {
                  accumulatedText += text;
                  await onToken(text);
                }
              } catch {
                // Ignore parse errors on SSE frames
              }
            }
          }
        });

        response.data.on('end', async () => {
          if (onComplete) await onComplete(accumulatedText);
          resolve(accumulatedText);
        });

        response.data.on('error', (err: any) => {
          if (onError) onError(err);
          reject(err);
        });
      });
    } catch (err: any) {
      const message = err.response?.data?.error?.message || err.message;
      throw new Error(`Gemini API error: ${message}`);
    }
  }
}
