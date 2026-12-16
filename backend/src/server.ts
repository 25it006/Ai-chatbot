import express, { Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import { config } from './config/index.js';
import { db } from './db/index.js';
import { generalLimiter } from './middleware/rateLimit.js';

import authRoutes from './routes/authRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import audioRoutes from './routes/audioRoutes.js';
import { registerChatSocket } from './services/chatSocket.js';

const app = express();
const httpServer = createServer(app);

/* ============================================================
   Socket.IO — real-time event hub
   ============================================================ */
export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
        callback(null, true);
      } else {
        callback(null, true); // permissive in dev
      }
    },
    credentials: true,
  },
  path: '/socket.io/',
});

// Middleware: authenticate socket via JWT token in handshake query
io.use((socket, next) => {
  try {
    const token = socket.handshake.query?.token as string | undefined;
    if (!token) {
      // Allow unauthenticated connections (they just won't join user rooms)
      return next();
    }
    const decoded = jwt.verify(token, config.jwt.accessSecret) as { userId: string };
    socket.data.userId = decoded.userId;
    next();
  } catch {
    // Invalid token — still allow connection (degraded)
    next();
  }
});

// Connection handler
io.on('connection', (socket) => {
  const userId = socket.data.userId as string | undefined;

  if (userId) {
    // Join a private room so we can broadcast to all tabs for this user
    socket.join(`user:${userId}`);
    console.log(`[Socket.IO] User ${userId} connected (socket: ${socket.id})`);
  }

  // Register real-time chat pipeline
  registerChatSocket(io, socket);

  // Relay: health check
  socket.on('ping_health', (cb) => {
    if (typeof cb === 'function') cb({ ok: true, ts: Date.now() });
  });

  socket.on('disconnect', (reason) => {
    if (userId) {
      console.log(`[Socket.IO] User ${userId} disconnected: ${reason}`);
    }
  });
});

/**
 * Helper: broadcast a new-message event to all open tabs/devices of a user.
 * Call this from chat/conversation controllers after saving a message.
 */
export function broadcastToUser(userId: string, event: string, data: unknown) {
  io.to(`user:${userId}`).emit(event, data);
}

/* ============================================================
   Express middleware
   ============================================================ */
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
        callback(null, true);
      } else {
        callback(null, true);
      }
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Attach io to request so controllers can emit events
app.use((req: any, _res, next) => {
  req.io = io;
  next();
});

// Global rate limiter
app.use(generalLimiter);

// Uploads static
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/audio', audioRoutes);

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    app: 'JD Varshan Chat Bot Backend',
    version: '2.0.0',
    realtime: 'socket.io',
    timestamp: new Date().toISOString(),
  });
});

// 404
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server] Unhandled Error:', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal Server Error' });
});

/* ============================================================
   Start
   ============================================================ */
async function startServer() {
  try {
    await db.init();

    httpServer.listen(config.port, () => {
      console.log(`=========================================`);
      console.log(`🚀 JD Varshan Chat Bot v2 running!`);
      console.log(`🌐 URL: http://localhost:${config.port}`);
      console.log(`📡 Env: ${config.nodeEnv}`);
      console.log(`⚡ Real-time: Socket.IO enabled`);
      console.log(`=========================================`);
    });
  } catch (error) {
    console.error('[Server] Fatal startup error:', error);
    process.exit(1);
  }
}

startServer();

export default app;
