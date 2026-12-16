import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/security.js';
import { db } from '../db/index.js';
import type { UserPublic } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: UserPublic;
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required. No token provided.' });
      return;
    }

    const payload = verifyAccessToken(token);
    if (!payload || !payload.userId) {
      res.status(401).json({ error: 'Invalid or expired access token.' });
      return;
    }

    const user = await db.getUserById(payload.userId);
    if (!user) {
      res.status(401).json({ error: 'User not found or deleted.' });
      return;
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar_url: user.avatar_url,
      email_verified: user.email_verified,
      created_at: user.created_at,
    };

    next();
  } catch (error) {
    console.error('[AuthMiddleware] Error:', error);
    res.status(500).json({ error: 'Internal authentication error.' });
  }
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const payload = verifyAccessToken(token);
      if (payload?.userId) {
        const user = await db.getUserById(payload.userId);
        if (user) {
          req.user = {
            id: user.id,
            name: user.name,
            email: user.email,
            avatar_url: user.avatar_url,
            email_verified: user.email_verified,
            created_at: user.created_at,
          };
        }
      }
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
}
