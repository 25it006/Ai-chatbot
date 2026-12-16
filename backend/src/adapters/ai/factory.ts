import type { AIProvider } from '../../types/index.js';
import { MockAIProvider } from './mock.js';
import { AnthropicProvider } from './anthropic.js';
import { OpenAIProvider } from './openai.js';
import { GeminiProvider } from './gemini.js';
import { NvidiaProvider } from './nvidia.js';
import { config } from '../../config/index.js';

export function getAIProvider(modelId?: string, customApiKey?: string): AIProvider {
  const model = (modelId || '').toLowerCase();

  // Explicit mock/demo — short-circuit immediately
  if (model.includes('mock') || model.includes('demo')) {
    return new MockAIProvider();
  }

  // NVIDIA NIM models (llama, mistral, nemotron, nvidia, nim, etc.)
  if (
    model.includes('llama') ||
    model.includes('mistral') ||
    model.includes('nemotron') ||
    model.includes('nvidia') ||
    model.includes('nim') ||
    model.includes('nv-')
  ) {
    if (customApiKey || config.ai.nvidiaApiKey) {
      return new NvidiaProvider();
    }
    return new MockAIProvider();
  }

  // Anthropic Claude
  if (model.includes('claude')) {
    if (customApiKey || config.ai.anthropicApiKey) {
      return new AnthropicProvider();
    }
  }

  // OpenAI GPT
  if (model.includes('gpt') || model.includes('o1') || model.includes('o3')) {
    if (customApiKey || config.ai.openaiApiKey) {
      return new OpenAIProvider();
    }
  }

  // Google Gemini
  if (model.includes('gemini')) {
    if (customApiKey || config.ai.geminiApiKey) {
      return new GeminiProvider();
    }
  }

  // Default provider from environment
  if (config.ai.defaultProvider === 'nvidia' && config.ai.nvidiaApiKey) {
    return new NvidiaProvider();
  }
  if (config.ai.defaultProvider === 'anthropic' && config.ai.anthropicApiKey) {
    return new AnthropicProvider();
  }
  if (config.ai.defaultProvider === 'openai' && config.ai.openaiApiKey) {
    return new OpenAIProvider();
  }
  if (config.ai.defaultProvider === 'gemini' && config.ai.geminiApiKey) {
    return new GeminiProvider();
  }

  return new MockAIProvider();
}
