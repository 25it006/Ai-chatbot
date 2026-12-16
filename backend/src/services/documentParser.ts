import fs from 'fs';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import { parse as parseCsv } from 'csv-parse/sync';

export interface ParsedDocument {
  text: string;
  summary?: string;
  charCount: number;
}

export async function parseDocumentFile(filePath: string, mimeType: string, originalName: string): Promise<ParsedDocument> {
  const ext = originalName.split('.').pop()?.toLowerCase() || '';

  try {
    const buffer = fs.readFileSync(filePath);

    // 1. PDF Documents
    if (mimeType === 'application/pdf' || ext === 'pdf') {
      const pdfData = await pdfParse(buffer);
      const text = pdfData.text.trim();
      return {
        text,
        charCount: text.length,
      };
    }

    // 2. Word (.docx) Documents
    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      ext === 'docx'
    ) {
      const docxResult = await mammoth.extractRawText({ buffer });
      const text = docxResult.value.trim();
      return {
        text,
        charCount: text.length,
      };
    }

    // 3. CSV Documents
    if (mimeType === 'text/csv' || ext === 'csv') {
      const records = parseCsv(buffer.toString('utf-8'), {
        skip_empty_lines: true,
        trim: true,
      });
      const formatted = records.map((row: string[]) => row.join(' | ')).join('\n');
      return {
        text: formatted,
        charCount: formatted.length,
      };
    }

    // 4. Plain Text, Markdown, JSON, Code files
    if (
      mimeType.startsWith('text/') ||
      ['txt', 'md', 'json', 'ts', 'js', 'html', 'css', 'py'].includes(ext)
    ) {
      const text = buffer.toString('utf-8').trim();
      return {
        text,
        charCount: text.length,
      };
    }

    // Images or other binaries
    return {
      text: `[Attached Media: ${originalName} (${mimeType})]`,
      charCount: 0,
    };
  } catch (err: any) {
    console.error(`[DocParser] Error extracting text from ${originalName}:`, err);
    return {
      text: `[Could not extract text from ${originalName}: ${err.message}]`,
      charCount: 0,
    };
  }
}
