import axios from 'axios';
import { config } from '../../config/index.js';
import type { AIProvider, ChatStreamOptions } from '../../types/index.js';

export class OpenAIProvider implements AIProvider {
  name = 'OpenAI';

  public async streamChat(options: ChatStreamOptions): Promise<string> {
    const { messages, model, systemPrompt, customApiKey, onToken, onComplete, onError } = options;
    const apiKey = customApiKey || config.ai.openaiApiKey;

    if (!apiKey) {
      throw new Error('OpenAI API Key is missing. Please set OPENAI_API_KEY in .env or provide it in Settings.');
    }

    const formattedMessages: any[] = [];
    if (systemPrompt) {
      formattedMessages.push({ role: 'system', content: systemPrompt });
    }

    for (const m of messages) {
      let content: any = m.content;
      // If there are image attachments, format multimodal content array
      const imageAtt = m.attachments?.find(a => a.file_type.startsWith('image/'));
      if (imageAtt) {
        content = [
          { type: 'text', text: m.content },
          {
            type: 'image_url',
            image_url: { url: imageAtt.file_url },
          },
        ];
      } else if (m.attachments && m.attachments.length > 0) {
        const docNotes = m.attachments
          .filter(a => a.extracted_text)
          .map(a => `\n\n[Attached File: ${a.file_name}]\n${a.extracted_text}\n`)
          .join('');
        content += docNotes;
      }
      formattedMessages.push({ role: m.role, content });
    }

    try {
      const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: model || 'gpt-4o',
          messages: formattedMessages,
          stream: true,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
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
                const delta = parsed.choices?.[0]?.delta?.content;
                if (delta) {
                  accumulatedText += delta;
                  await onToken(delta);
                }
              } catch {
                // Ignore chunk parse errors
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
      throw new Error(`OpenAI API error: ${message}`);
    }
  }
}
