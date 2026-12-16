import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'jd-varshan-jwt-access-secret-production-2026',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'jd-varshan-jwt-refresh-secret-production-2026',
    accessExpiresIn: '15m',
    refreshExpiresInDays: 7,
  },

  database: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/jd_varshan_chat',
    useFallback: process.env.DB_FALLBACK !== 'false', // Default true for zero-config local dev
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    useFallback: process.env.REDIS_FALLBACK !== 'false',
  },

  ai: {
    defaultProvider: process.env.DEFAULT_AI_PROVIDER || 'nvidia', // mock / nvidia / anthropic / openai / gemini
    nvidiaApiKey: process.env.NVIDIA_API_KEY || '',
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
  },

  search: {
    serperApiKey: process.env.SERPER_API_KEY || '',
    bingApiKey: process.env.BING_API_KEY || '',
  },

  storage: {
    type: (process.env.STORAGE_TYPE || 'local') as 'local' | 's3',
    localUploadDir: path.resolve(process.cwd(), 'uploads'),
    s3: {
      endpoint: process.env.S3_ENDPOINT || '',
      bucket: process.env.S3_BUCKET || '',
      accessKey: process.env.AWS_ACCESS_KEY_ID || '',
      secretKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    },
  },
};
