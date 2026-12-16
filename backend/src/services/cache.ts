import { Redis } from 'ioredis';
import { config } from '../config/index.js';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number | null;
}

class CacheService {
  private redis: InstanceType<typeof Redis> | null = null;
  private isRedisConnected = false;
  private memoryStore: Map<string, MemoryCacheEntry> = new Map();

  constructor() {
    this.init();
  }

  private init() {
    if (config.redis.useFallback) {
      try {
        const client = new Redis(config.redis.url, {
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
          retryStrategy: () => null, // don't loop forever if down
          lazyConnect: true,
        });

        client.connect().then(() => {
          this.redis = client;
          this.isRedisConnected = true;
          console.log('[Cache] Connected to Redis successfully.');
        }).catch(() => {
          console.log('[Cache] Redis unreachable; using zero-config in-memory cache.');
          this.isRedisConnected = false;
          this.redis = null;
        });
      } catch {
        this.isRedisConnected = false;
      }
    }
  }

  public async get(key: string): Promise<string | null> {
    if (this.isRedisConnected && this.redis) {
      try {
        return await this.redis.get(key);
      } catch {
        // fallback
      }
    }

    const entry = this.memoryStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.memoryStore.delete(key);
      return null;
    }
    return entry.value;
  }

  public async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.isRedisConnected && this.redis) {
      try {
        if (ttlSeconds) {
          await this.redis.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.redis.set(key, value);
        }
        return;
      } catch {
        // fallback
      }
    }

    const expiresAt = ttlSeconds ? Date.now() + ttlSeconds * 1000 : null;
    this.memoryStore.set(key, { value, expiresAt });
  }

  public async del(key: string): Promise<void> {
    if (this.isRedisConnected && this.redis) {
      try {
        await this.redis.del(key);
        return;
      } catch {
        // fallback
      }
    }
    this.memoryStore.delete(key);
  }

  public async increment(key: string, ttlSeconds = 60): Promise<number> {
    if (this.isRedisConnected && this.redis) {
      try {
        const val = await this.redis.incr(key);
        if (val === 1) {
          await this.redis.expire(key, ttlSeconds);
        }
        return val;
      } catch {
        // fallback
      }
    }

    const entry = this.memoryStore.get(key);
    let count = 1;
    if (entry && (!entry.expiresAt || Date.now() <= entry.expiresAt)) {
      count = parseInt(entry.value, 10) + 1;
    }
    const expiresAt = Date.now() + ttlSeconds * 1000;
    this.memoryStore.set(key, { value: count.toString(), expiresAt });
    return count;
  }
}

export const cache = new CacheService();
