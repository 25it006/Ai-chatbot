import pg from 'pg';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config/index.js';
import type { User, Conversation, Message, Attachment, Session, SearchHit, SearchMatch } from '../types/index.js';

const { Pool } = pg;

interface LocalDataStore {
  users: User[];
  conversations: Conversation[];
  messages: Message[];
  attachments: Attachment[];
  sessions: Session[];
}

class DatabaseManager {
  private pool: pg.Pool | null = null;
  private isPostgresConnected = false;
  private localDbPath: string;
  private localData: LocalDataStore;

  constructor() {
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.localDbPath = path.join(dataDir, 'db.json');

    // Initialize in-memory or load from file
    if (fs.existsSync(this.localDbPath)) {
      try {
        const raw = fs.readFileSync(this.localDbPath, 'utf-8');
        this.localData = JSON.parse(raw);
      } catch {
        this.localData = { users: [], conversations: [], messages: [], attachments: [], sessions: [] };
      }
    } else {
      this.localData = { users: [], conversations: [], messages: [], attachments: [], sessions: [] };
      this.saveLocal();
    }
  }

  private saveLocal() {
    try {
      fs.writeFileSync(this.localDbPath, JSON.stringify(this.localData, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DB] Failed to save local DB:', err);
    }
  }

  public async init(): Promise<void> {
    if (config.database.useFallback) {
      try {
        this.pool = new Pool({
          connectionString: config.database.url,
          connectionTimeoutMillis: 2000,
        });
        const client = await this.pool.connect();
        client.release();
        this.isPostgresConnected = true;
        console.log('[DB] Connected to PostgreSQL successfully.');
        await this.runMigrations();
        return;
      } catch {
        console.log('[DB] PostgreSQL unreachable; using embedded zero-config local datastore (data/db.json).');
        this.isPostgresConnected = false;
        this.pool = null;
      }
    } else {
      this.pool = new Pool({ connectionString: config.database.url });
      await this.runMigrations();
      this.isPostgresConnected = true;
    }
  }

  private async runMigrations() {
    if (!this.pool || !this.isPostgresConnected) return;
    try {
      const schemaSqlPath = path.resolve(process.cwd(), 'src/db/schema.sql');
      if (fs.existsSync(schemaSqlPath)) {
        const sql = fs.readFileSync(schemaSqlPath, 'utf-8');
        await this.pool.query(sql);
        console.log('[DB] PostgreSQL schema checked and migrated.');
      }
    } catch (err) {
      console.error('[DB] Migration warning:', err);
    }
  }

  // --- User Repository ---
  public async createUser(data: Omit<User, 'id' | 'created_at'>): Promise<User> {
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const newUser: User = {
      id,
      created_at,
      ...data,
      failed_login_attempts: data.failed_login_attempts || 0,
      email_verified: data.email_verified || false,
    };

    if (this.isPostgresConnected && this.pool) {
      const query = `
        INSERT INTO users (id, name, email, password_hash, avatar_url, email_verified, verification_token, failed_login_attempts, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *;
      `;
      const res = await this.pool.query(query, [
        newUser.id, newUser.name, newUser.email.toLowerCase(), newUser.password_hash,
        newUser.avatar_url, newUser.email_verified, newUser.verification_token, newUser.failed_login_attempts, newUser.created_at,
      ]);
      return res.rows[0];
    } else {
      this.localData.users.push(newUser);
      this.saveLocal();
      return newUser;
    }
  }

  public async getUserByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.toLowerCase().trim();
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1', [normalizedEmail]);
      return res.rows[0] || null;
    } else {
      return this.localData.users.find(u => u.email.toLowerCase() === normalizedEmail) || null;
    }
  }

  public async getUserById(id: string): Promise<User | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
      return res.rows[0] || null;
    } else {
      return this.localData.users.find(u => u.id === id) || null;
    }
  }

  public async getUserByResetToken(token: string): Promise<User | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM users WHERE reset_token = $1 AND reset_token_expires > CURRENT_TIMESTAMP LIMIT 1',
        [token]
      );
      return res.rows[0] || null;
    } else {
      const now = new Date().toISOString();
      return this.localData.users.find(
        u => u.reset_token === token && u.reset_token_expires && u.reset_token_expires > now
      ) || null;
    }
  }

  public async updateUser(id: string, updates: Partial<User>): Promise<User | null> {
    if (this.isPostgresConnected && this.pool) {
      const fields = Object.keys(updates);
      if (fields.length === 0) return this.getUserById(id);
      const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
      const values = [id, ...fields.map(f => (updates as any)[f])];
      const res = await this.pool.query(`UPDATE users SET ${setClause} WHERE id = $1 RETURNING *`, values);
      return res.rows[0] || null;
    } else {
      const userIndex = this.localData.users.findIndex(u => u.id === id);
      if (userIndex === -1) return null;
      this.localData.users[userIndex] = { ...this.localData.users[userIndex], ...updates };
      this.saveLocal();
      return this.localData.users[userIndex];
    }
  }

  public async deleteUser(id: string): Promise<boolean> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('DELETE FROM users WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    } else {
      const initialLen = this.localData.users.length;
      this.localData.users = this.localData.users.filter(u => u.id !== id);
      this.localData.conversations = this.localData.conversations.filter(c => c.user_id !== id);
      this.localData.sessions = this.localData.sessions.filter(s => s.user_id !== id);
      this.saveLocal();
      return this.localData.users.length < initialLen;
    }
  }

  // --- Conversations Repository ---
  public async createConversation(userId: string, title = 'New Conversation'): Promise<Conversation> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const conv: Conversation = {
      id,
      user_id: userId,
      title,
      pinned: false,
      created_at: now,
      updated_at: now,
    };

    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'INSERT INTO conversations (id, user_id, title, pinned, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
        [conv.id, conv.user_id, conv.title, conv.pinned, conv.created_at, conv.updated_at]
      );
      return res.rows[0];
    } else {
      this.localData.conversations.unshift(conv);
      this.saveLocal();
      return conv;
    }
  }

  public async getConversationsByUserId(userId: string, search?: string): Promise<Conversation[]> {
    if (this.isPostgresConnected && this.pool) {
      let query = 'SELECT * FROM conversations WHERE user_id = $1';
      const params: any[] = [userId];
      if (search && search.trim()) {
        query += ' AND (LOWER(title) LIKE $2 OR id IN (SELECT conversation_id FROM messages WHERE LOWER(content) LIKE $2))';
        params.push(`%${search.toLowerCase().trim()}%`);
      }
      query += ' ORDER BY pinned DESC, updated_at DESC';
      const res = await this.pool.query(query, params);
      return res.rows;
    } else {
      let filtered = this.localData.conversations.filter(c => c.user_id === userId);
      if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        const matchingConvIds = new Set(
          this.localData.messages
            .filter(m => m.content.toLowerCase().includes(q))
            .map(m => m.conversation_id)
        );
        filtered = filtered.filter(c => c.title.toLowerCase().includes(q) || matchingConvIds.has(c.id));
      }
      return filtered.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      });
    }
  }

  public async getConversationById(id: string, userId: string): Promise<Conversation | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM conversations WHERE id = $1 AND user_id = $2 LIMIT 1',
        [id, userId]
      );
      return res.rows[0] || null;
    } else {
      return this.localData.conversations.find(c => c.id === id && c.user_id === userId) || null;
    }
  }

  public async updateConversation(id: string, userId: string, updates: Partial<Conversation>): Promise<Conversation | null> {
    const now = new Date().toISOString();
    const finalUpdates = { ...updates, updated_at: now };

    if (this.isPostgresConnected && this.pool) {
      const fields = Object.keys(finalUpdates);
      const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
      const values = [id, userId, ...fields.map(f => (finalUpdates as any)[f])];
      const res = await this.pool.query(
        `UPDATE conversations SET ${setClause} WHERE id = $1 AND user_id = $2 RETURNING *`,
        values
      );
      return res.rows[0] || null;
    } else {
      const idx = this.localData.conversations.findIndex(c => c.id === id && c.user_id === userId);
      if (idx === -1) return null;
      this.localData.conversations[idx] = { ...this.localData.conversations[idx], ...finalUpdates };
      this.saveLocal();
      return this.localData.conversations[idx];
    }
  }

  public async deleteConversation(id: string, userId: string): Promise<boolean> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'DELETE FROM conversations WHERE id = $1 AND user_id = $2',
        [id, userId]
      );
      return (res.rowCount ?? 0) > 0;
    } else {
      const exists = this.localData.conversations.some(c => c.id === id && c.user_id === userId);
      if (!exists) return false;
      this.localData.conversations = this.localData.conversations.filter(c => c.id !== id);
      this.localData.messages = this.localData.messages.filter(m => m.conversation_id !== id);
      this.saveLocal();
      return true;
    }
  }

  // --- Messages Repository ---
  public async createMessage(data: Omit<Message, 'id' | 'created_at'>): Promise<Message> {
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const msg: Message = {
      id,
      created_at,
      ...data,
      citations: data.citations || [],
      attachments: data.attachments || [],
    };

    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'INSERT INTO messages (id, conversation_id, role, content, parent_id, citations, feedback, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
        [msg.id, msg.conversation_id, msg.role, msg.content, msg.parent_id, JSON.stringify(msg.citations), msg.feedback, msg.created_at]
      );
      // update conversation updated_at
      await this.pool.query('UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1', [msg.conversation_id]);

      // Save attachments if any
      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          await this.createAttachment({
            ...att,
            message_id: msg.id,
          });
        }
      }
      return { ...res.rows[0], attachments: msg.attachments };
    } else {
      this.localData.messages.push(msg);
      // update conversation updated_at
      const conv = this.localData.conversations.find(c => c.id === msg.conversation_id);
      if (conv) conv.updated_at = created_at;

      // Save attachments
      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          this.localData.attachments.push({
            id: crypto.randomUUID(),
            created_at,
            message_id: msg.id,
            file_name: att.file_name,
            file_url: att.file_url,
            file_type: att.file_type,
            file_size: att.file_size,
            extracted_text: att.extracted_text,
          });
        }
      }
      this.saveLocal();
      return msg;
    }
  }

  public async getMessagesByConversationId(conversationId: string): Promise<Message[]> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC',
        [conversationId]
      );
      const messages: Message[] = res.rows;
      for (const m of messages) {
        const attRes = await this.pool.query(
          'SELECT * FROM attachments WHERE message_id = $1',
          [m.id]
        );
        m.attachments = attRes.rows;
      }
      return messages;
    } else {
      return this.localData.messages
        .filter(m => m.conversation_id === conversationId)
        .map(m => ({
          ...m,
          attachments: this.localData.attachments.filter(a => a.message_id === m.id),
        }))
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    }
  }

  public async getMessageById(id: string): Promise<Message | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('SELECT * FROM messages WHERE id = $1 LIMIT 1', [id]);
      if (res.rows.length === 0) return null;
      const msg = res.rows[0];
      const attRes = await this.pool.query('SELECT * FROM attachments WHERE message_id = $1', [msg.id]);
      msg.attachments = attRes.rows;
      return msg;
    } else {
      const msg = this.localData.messages.find(m => m.id === id);
      if (!msg) return null;
      return {
        ...msg,
        attachments: this.localData.attachments.filter(a => a.message_id === msg.id),
      };
    }
  }

  public async updateMessageFeedback(id: string, feedback: 'like' | 'dislike' | null): Promise<Message | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'UPDATE messages SET feedback = $1 WHERE id = $2 RETURNING *',
        [feedback, id]
      );
      return res.rows[0] || null;
    } else {
      const msg = this.localData.messages.find(m => m.id === id);
      if (!msg) return null;
      msg.feedback = feedback;
      this.saveLocal();
      return msg;
    }
  }

  public async deleteMessage(id: string): Promise<boolean> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('DELETE FROM messages WHERE id = $1', [id]);
      return (res.rowCount ?? 0) > 0;
    } else {
      const initial = this.localData.messages.length;
      this.localData.messages = this.localData.messages.filter(m => m.id !== id);
      this.localData.attachments = this.localData.attachments.filter(a => a.message_id !== id);
      this.saveLocal();
      return this.localData.messages.length < initial;
    }
  }

  // --- Attachments Repository ---
  public async createAttachment(att: Omit<Attachment, 'id' | 'created_at'>): Promise<Attachment> {
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const item: Attachment = {
      id,
      created_at,
      ...att,
    };

    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'INSERT INTO attachments (id, message_id, file_name, file_url, file_type, file_size, extracted_text, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *',
        [item.id, item.message_id, item.file_name, item.file_url, item.file_type, item.file_size, item.extracted_text, item.created_at]
      );
      return res.rows[0];
    } else {
      this.localData.attachments.push(item);
      this.saveLocal();
      return item;
    }
  }

  // --- Sessions Repository ---
  public async createSession(userId: string, refreshTokenHash: string, expiresAt: Date): Promise<Session> {
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    const session: Session = {
      id,
      user_id: userId,
      refresh_token_hash: refreshTokenHash,
      expires_at: expiresAt.toISOString(),
      created_at,
    };

    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'INSERT INTO sessions (id, user_id, refresh_token_hash, expires_at, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [session.id, session.user_id, session.refresh_token_hash, session.expires_at, session.created_at]
      );
      return res.rows[0];
    } else {
      this.localData.sessions.push(session);
      this.saveLocal();
      return session;
    }
  }

  public async getSessionByHash(refreshTokenHash: string): Promise<Session | null> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query(
        'SELECT * FROM sessions WHERE refresh_token_hash = $1 AND expires_at > CURRENT_TIMESTAMP LIMIT 1',
        [refreshTokenHash]
      );
      return res.rows[0] || null;
    } else {
      const now = new Date().toISOString();
      return this.localData.sessions.find(s => s.refresh_token_hash === refreshTokenHash && s.expires_at > now) || null;
    }
  }

  public async deleteSessionByHash(refreshTokenHash: string): Promise<boolean> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('DELETE FROM sessions WHERE refresh_token_hash = $1', [refreshTokenHash]);
      return (res.rowCount ?? 0) > 0;
    } else {
      const initial = this.localData.sessions.length;
      this.localData.sessions = this.localData.sessions.filter(s => s.refresh_token_hash !== refreshTokenHash);
      this.saveLocal();
      return this.localData.sessions.length < initial;
    }
  }

  public async deleteSessionsByUserId(userId: string): Promise<boolean> {
    if (this.isPostgresConnected && this.pool) {
      const res = await this.pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      return (res.rowCount ?? 0) > 0;
    } else {
      this.localData.sessions = this.localData.sessions.filter(s => s.user_id !== userId);
      this.saveLocal();
      return true;
    }
  }

  public async searchFullText(userId: string, query: string, filter?: string): Promise<SearchHit[]> {
    const q = (query || '').toLowerCase().trim();
    const userConvs = await this.getConversationsByUserId(userId);
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
    const weekStart = todayStart - 6 * 86_400_000;

    const results: SearchHit[] = [];

    for (const conv of userConvs) {
      const convTime = new Date(conv.updated_at).getTime();

      // Check date filter
      if (filter === 'today' && convTime < todayStart) continue;
      if (filter === 'week' && convTime < weekStart) continue;

      const messages = await this.getMessagesByConversationId(conv.id);

      // Check attachment filter
      if (filter === 'files') {
        const hasFiles = messages.some(m => m.attachments?.some(a => /\.(pdf|doc|docx|csv|txt|md|xlsx|json)/i.test(a.file_name) || !a.file_type.startsWith('image/')));
        if (!hasFiles) continue;
      } else if (filter === 'images') {
        const hasImages = messages.some(m => m.attachments?.some(a => a.file_type.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|svg)/i.test(a.file_name)));
        if (!hasImages) continue;
      } else if (filter === 'voice') {
        const hasVoice = messages.some(m => m.attachments?.some(a => a.file_type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|webm)/i.test(a.file_name)));
        if (!hasVoice) continue;
      }

      const matches: SearchMatch[] = [];

      // Check title match
      if (!q || conv.title.toLowerCase().includes(q)) {
        if (q && conv.title.toLowerCase().includes(q)) {
          matches.push({
            matchType: 'title',
            snippet: conv.title,
          });
        }
      }

      // Check message content matches
      for (const msg of messages) {
        if (!q) {
          // If no query, include latest message as snippet
          if (matches.length === 0) {
            matches.push({
              messageId: msg.id,
              role: msg.role as 'user' | 'assistant',
              snippet: msg.content.slice(0, 100) + (msg.content.length > 100 ? '…' : ''),
              createdAt: msg.created_at,
              matchType: 'content',
            });
          }
          continue;
        }

        const lowerContent = msg.content.toLowerCase();
        const matchIdx = lowerContent.indexOf(q);
        if (matchIdx !== -1) {
          const start = Math.max(0, matchIdx - 35);
          const end = Math.min(msg.content.length, matchIdx + q.length + 55);
          const snippet = (start > 0 ? '…' : '') + msg.content.slice(start, end).replace(/\n+/g, ' ') + (end < msg.content.length ? '…' : '');
          matches.push({
            messageId: msg.id,
            role: msg.role as 'user' | 'assistant',
            snippet,
            createdAt: msg.created_at,
            matchType: 'content',
          });
        }
      }

      if (matches.length > 0 || !q) {
        results.push({
          conversationId: conv.id,
          conversationTitle: conv.title,
          updatedAt: conv.updated_at,
          matches: matches.slice(0, 4),
        });
      }
    }

    return results;
  }
}

export const db = new DatabaseManager();

