import axios from 'axios';
import { config } from '../../config/index.js';
import type { AIProvider, ChatStreamOptions } from '../../types/index.js';

export class AnthropicProvider implements AIProvider {
  name = 'Anthropic Claude';

  public async streamChat(options: ChatStreamOptions): Promise<string> {
    const { messages, model, systemPrompt, customApiKey, onToken, onComplete, onError } = options;
    const apiKey = customApiKey || config.ai.anthropicApiKey;

    if (!apiKey) {
      throw new Error('Anthropic API Key is missing. Please set ANTHROPIC_API_KEY in .env or provide it in Settings.');
    }

    const formattedMessages = messages
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => {
        let content = m.content;
        if (m.attachments && m.attachments.length > 0) {
          const docNotes = m.attachments
            .filter(a => a.extracted_text)
            .map(a => `\n\n[Attached File: ${a.file_name}]\n${a.extracted_text}\n`)
            .join('');
          content += docNotes;
        }
        return {
          role: m.role,
          content,
        };
      });

    try {
      const response = await axios.post(
        'https://api.anthropic.com/v1/messages',
        {
          model: model || 'claude-3-5-sonnet-20241022',
          max_tokens: 4096,
          system: systemPrompt || 'You are JD Varshan Chat Bot, an elite AI assistant.',
          messages: formattedMessages,
          stream: true,
        },
        {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json',
          },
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
              if (dataStr === '[DONE]') continue;
              try {
                const parsed = JSON.parse(dataStr);
                if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                  const text = parsed.delta.text;
                  accumulatedText += text;
                  await onToken(text);
                }
              } catch {
                // Ignore parse errors on partial frames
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
      throw new Error(`Anthropic Claude API error: ${message}`);
    }
  }
}
