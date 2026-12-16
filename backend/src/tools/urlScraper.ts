import axios from 'axios';
import * as cheerio from 'cheerio';

export interface ScrapedPageResult {
  url: string;
  title: string;
  content: string;
  isPaywalledOrBlocked: boolean;
  error?: string;
}

export async function scrapeUrl(targetUrl: string): Promise<ScrapedPageResult> {
  try {
    const parsedUrl = new URL(targetUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return {
        url: targetUrl,
        title: 'Invalid URL',
        content: '',
        isPaywalledOrBlocked: true,
        error: 'Only HTTP and HTTPS URLs are supported.',
      };
    }

    const response = await axios.get(targetUrl, {
      timeout: 8000,
      maxContentLength: 1024 * 1024 * 2, // 2MB max
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 JDVarshanBot/1.0',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    const $ = cheerio.load(response.data);

    // Remove unwanted non-content tags
    $('script, style, noscript, nav, footer, iframe, header, svg, aside, .advertisement, .ad, #comments').remove();

    const title = $('title').text().trim() || $('h1').first().text().trim() || parsedUrl.hostname;

    // Check common paywall / access barrier keywords
    const rawText = $('body').text().replace(/\s+/g, ' ').trim();
    const isPaywalled =
      rawText.toLowerCase().includes('subscribe to read') ||
      rawText.toLowerCase().includes('you have reached your limit of free articles') ||
      rawText.toLowerCase().includes('exclusive access for subscribers') ||
      rawText.toLowerCase().includes('please enable javascript to view this page') ||
      rawText.toLowerCase().includes('access denied |');

    // Extract core paragraphs and headings
    const contentBlocks: string[] = [];
    $('h1, h2, h3, p, li, blockquote').each((_, el) => {
      const text = $(el).text().trim();
      if (text.length > 20) {
        contentBlocks.push(text);
      }
    });

    const extractedText = contentBlocks.join('\n\n').slice(0, 12000); // Truncate to safe token window

    return {
      url: targetUrl,
      title,
      content: extractedText || rawText.slice(0, 4000),
      isPaywalledOrBlocked: isPaywalled,
      error: isPaywalled ? 'This page appears to have a paywall or subscriber restriction.' : undefined,
    };
  } catch (err: any) {
    const status = err.response?.status;
    let message = 'Unable to access link.';
    if (status === 403 || status === 401) {
      message = 'Access forbidden or paywalled (HTTP ' + status + ').';
    } else if (status === 404) {
      message = 'Page not found (HTTP 404).';
    } else if (err.code === 'ECONNABORTED') {
      message = 'Request timed out after 8 seconds.';
    }

    return {
      url: targetUrl,
      title: 'Failed to access link',
      content: '',
      isPaywalledOrBlocked: true,
      error: message,
    };
  }
}
