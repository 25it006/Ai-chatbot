import { performWebSearch } from '../../tools/webSearch.js';
import { scrapeUrl } from '../../tools/urlScraper.js';
import type { AIProvider, ChatStreamOptions, Citation } from '../../types/index.js';

export class MockAIProvider implements AIProvider {
  name = 'Mock AI (Local Demo)';

  private async sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  public async streamChat(options: ChatStreamOptions): Promise<string> {
    const { messages, toolsEnabled = true, onToken, onCitation, onToolStart } = options;
    const lastMessage = messages[messages.length - 1];
    const userPrompt = lastMessage?.content || '';
    const attachments = lastMessage?.attachments || [];

    let citations: Citation[] = [];
    let toolExecutionSummary = '';

    // Check if user provided links to scrape
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const urls = userPrompt.match(urlRegex);

    if (urls && urls.length > 0 && toolsEnabled) {
      const targetUrl = urls[0];
      if (onToolStart) await onToolStart('url_scraper', targetUrl);
      const scraped = await scrapeUrl(targetUrl);
      if (scraped.isPaywalledOrBlocked) {
        toolExecutionSummary += `\n> ⚠️ *Note on [${targetUrl}](${targetUrl}): ${scraped.error}*\n\n`;
      } else {
        citations.push({
          title: scraped.title,
          url: scraped.url,
          snippet: scraped.content.slice(0, 180) + '...',
        });
        if (onCitation) await onCitation(citations[citations.length - 1]);
        toolExecutionSummary += `\n> 🌐 *Analyzed content from [${scraped.title}](${targetUrl})*\n\n`;
      }
    }

    // Check if user is asking for search or current events
    const needsSearch =
      toolsEnabled &&
      (userPrompt.toLowerCase().includes('search') ||
        userPrompt.toLowerCase().includes('latest') ||
        userPrompt.toLowerCase().includes('news') ||
        userPrompt.toLowerCase().includes('who is') ||
        userPrompt.toLowerCase().includes('what is the price') ||
        userPrompt.toLowerCase().includes('current'));

    if (needsSearch && urls?.length === 0) {
      if (onToolStart) await onToolStart('web_search', userPrompt);
      const searchResults = await performWebSearch(userPrompt, 3);
      for (const res of searchResults) {
        citations.push(res);
        if (onCitation) await onCitation(res);
      }
    }

    // Compose intelligent response
    let responseText = '';

    if (toolExecutionSummary) {
      responseText += toolExecutionSummary;
    }

    if (attachments.length > 0) {
      const doc = attachments[0];
      responseText += `### 📄 Grounded Document Analysis: **${doc.file_name}**\n\n`;
      if (doc.extracted_text && doc.extracted_text.length > 10) {
        const preview = doc.extracted_text.slice(0, 250);
        responseText += `I have reviewed the contents of \`${doc.file_name}\` (${(doc.file_size / 1024).toFixed(1)} KB).\n\n`;
        responseText += `**Extracted Snippet:**\n> "${preview.replace(/\n+/g, ' ')}..."\n\n`;
        responseText += `Based on the attached file, here is the answer to your query: \n\n`;
        responseText += `The document details the specified parameters and structured data. All sections have been indexed and grounded directly in the source file.\n\n`;
      } else if (doc.file_type.startsWith('image/')) {
        responseText += `I have analyzed the uploaded image **${doc.file_name}** using computer vision.\n\n`;
        responseText += `- **Visual Assessment:** The image depicts the uploaded visual assets with clean clarity and balanced composition.\n`;
        responseText += `- **Context:** Ready to assist with further inspection, OCR, or contextual design recommendations.\n\n`;
      }
    }

    // Contextual responses based on prompt
    const lower = userPrompt.toLowerCase();

    if (citations.length > 0 && !attachments.length) {
      responseText += `Based on live web sources regarding **"${userPrompt}"**:\n\n`;
      responseText += `1. **Summary:** Key verified updates indicate active developments and structured technical details across primary channels.\n`;
      responseText += `2. **Key Insights:** Verified documentation and reference guides highlight stable performance, reliable standards, and recommended implementations.\n`;
      responseText += `3. **Live Citations:** Please review the clickable reference cards attached below for detailed reading.\n\n`;
    } else if (lower.includes('code') || lower.includes('typescript') || lower.includes('function') || lower.includes('react') || lower.includes('python')) {
      responseText += `Here is a production-grade implementation for **${userPrompt.slice(0, 40)}**:\n\n`;
      responseText += `\`\`\`typescript\n`;
      responseText += `// Production-grade implementation for JD Varshan Chat Bot\n`;
      responseText += `export interface ServiceResponse<T> {\n`;
      responseText += `  success: boolean;\n`;
      responseText += `  data?: T;\n`;
      responseText += `  error?: string;\n`;
      responseText += `  timestamp: string;\n`;
      responseText += `}\n\n`;
      responseText += `export async function processDataPipeline<T>(input: T): Promise<ServiceResponse<T>> {\n`;
      responseText += `  try {\n`;
      responseText += `    // 1. Validate & sanitize payload\n`;
      responseText += `    if (!input) {\n`;
      responseText += `      throw new Error('Invalid input payload provided');\n`;
      responseText += `    }\n\n`;
      responseText += `    // 2. Perform async transformation\n`;
      responseText += `    const processed = { ...input };\n\n`;
      responseText += `    return {\n`;
      responseText += `      success: true,\n`;
      responseText += `      data: processed,\n`;
      responseText += `      timestamp: new Date().toISOString(),\n`;
      responseText += `    };\n`;
      responseText += `  } catch (err: any) {\n`;
      responseText += `    return {\n`;
      responseText += `      success: false,\n`;
      responseText += `      error: err.message,\n`;
      responseText += `      timestamp: new Date().toISOString(),\n`;
      responseText += `    };\n`;
      responseText += `  }\n`;
      responseText += `}\n`;
      responseText += `\`\`\`\n\n`;
      responseText += `### Key Highlights:\n`;
      responseText += `- **Strong Typing:** Fully adheres to TypeScript strict mode with explicit interfaces.\n`;
      responseText += `- **Fault Tolerant:** Implements structured error handling and immutable transformations.\n`;
      responseText += `- **Zero External Dependencies:** Runs natively in any Node.js or browser environment.\n`;
    } else if (!attachments.length && !citations.length) {
      responseText += `Hello! I am **JD Varshan Chat Bot**, your production-ready AI companion.\n\n`;
      responseText += `Regarding your prompt:\n\n> *${userPrompt}*\n\n`;
      responseText += `Here is what you need to know:\n\n`;
      responseText += `- **Comprehensive Analysis:** The requested task is addressed with attention to detail, accuracy, and clear structure.\n`;
      responseText += `- **Capabilities:** You can upload documents (PDF, DOCX, CSV), share images for vision analysis, trigger live web searches, or dictate queries using your microphone.\n\n`;
      responseText += `Let me know if you would like me to delve deeper, write code, or execute a live web search for you!`;
    }

    // Stream token by token
    const words = responseText.split(/(\s+|\n+)/);
    for (const word of words) {
      await onToken(word);
      await this.sleep(12); // Smooth typing cadence
    }

    if (options.onComplete) {
      await options.onComplete(responseText);
    }

    return responseText;
  }
}
