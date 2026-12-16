import { Request, Response } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  hashPassword,
  comparePassword,
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  generateSecureToken,
} from '../utils/security.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  avatar_url: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const parseResult = registerSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.errors[0].message });
      return;
    }

    const { name, email, password, avatar_url } = parseResult.data;
    const existing = await db.getUserByEmail(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const password_hash = await hashPassword(password);
    const verification_token = generateSecureToken();

    const user = await db.createUser({
      name,
      email,
      password_hash,
      avatar_url: avatar_url || `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name)}`,
      email_verified: true, // auto-verify in local dev
      verification_token,
      failed_login_attempts: 0,
    });

    const accessToken = generateAccessToken(user.id);
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.createSession(user.id, refreshTokenHash, expiresAt);

    res.cookie('refreshToken', rawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(201).json({
      message: 'Account created successfully.',
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url,
        email_verified: user.email_verified,
        created_at: user.created_at,
      },
    });
  } catch (err: any) {
    console.error('[Auth] Register error:', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
}

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.errors[0].message });
      return;
    }

    const { email, password } = parseResult.data;
    const user = await db.getUserByEmail(email);

    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    // Check account lockout
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const waitMinutes = Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / (60 * 1000));
      res.status(423).json({
        error: `Account temporarily locked due to repeated failed login attempts. Please try again in ${waitMinutes} minute(s).`,
      });
      return;
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      const attempts = (user.failed_login_attempts || 0) + 1;
      let locked_until: string | undefined = undefined;

      if (attempts >= 5) {
        // Lock for 15 minutes
        locked_until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      }

      await db.updateUser(user.id, {
        failed_login_attempts: attempts,
        locked_until,
      });

      if (attempts >= 5) {
        res.status(423).json({
          error: 'Maximum login attempts exceeded. Account is locked for 15 minutes.',
        });
        return;
      }

      res.status(401).json({
        error: `Invalid email or password. Attempt ${attempts} of 5.`,
      });
      return;
    }

    // Reset failed login attempts on successful login
    if (user.failed_login_attempts > 0 || user.locked_until) {
      await db.updateUser(user.id, {
        failed_login_attempts: 0,
        locked_until: undefined,
      });
    }

    const accessToken = generateAccessToken(user.id);
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.createSession(user.id, refreshTokenHash, expiresAt);

    res.cookie('refreshToken', rawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      message: 'Login successful.',
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url,
        email_verified: user.email_verified,
        created_at: user.created_at,
      },
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err);
    res.status(500).json({ error: 'Server error during login.' });
  }
}

export async function refreshToken(req: Request, res: Response): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!rawRefreshToken) {
      res.status(401).json({ error: 'No refresh token provided.' });
      return;
    }

    const hash = hashToken(rawRefreshToken);
    const session = await db.getSessionByHash(hash);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session.' });
      return;
    }

    const user = await db.getUserById(session.user_id);
    if (!user) {
      res.status(401).json({ error: 'User does not exist.' });
      return;
    }

    // Rotate refresh token
    await db.deleteSessionByHash(hash);
    const newRawRefreshToken = generateRefreshToken();
    const newHash = hashToken(newRawRefreshToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.createSession(user.id, newHash, expiresAt);

    const accessToken = generateAccessToken(user.id);

    res.cookie('refreshToken', newRawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url,
        email_verified: user.email_verified,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    console.error('[Auth] Refresh error:', err);
    res.status(500).json({ error: 'Server error refreshing token.' });
  }
}

export async function logout(req: Request, res: Response): Promise<void> {
  try {
    const rawRefreshToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (rawRefreshToken) {
      const hash = hashToken(rawRefreshToken);
      await db.deleteSessionByHash(hash);
    }

    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Server error during logout.' });
  }
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'Email is required.' });
      return;
    }

    const user = await db.getUserByEmail(email);
    if (!user) {
      // Don't disclose user non-existence to avoid account enumeration
      res.json({ message: 'If that email exists in our system, a password reset link has been dispatched.' });
      return;
    }

    const resetToken = generateSecureToken();
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour

    await db.updateUser(user.id, {
      reset_token: resetToken,
      reset_token_expires: resetExpires,
    });

    console.log(`[Auth] Password reset token for ${email}: ${resetToken}`);

    res.json({
      message: 'If that email exists in our system, a password reset link has been dispatched.',
      // Included for effortless local developer evaluation
      devResetToken: resetToken,
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error initiating password reset.' });
  }
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  try {
    const { token, newPassword } = req.body;
    if (!token || !newPassword) {
      res.status(400).json({ error: 'Token and new password are required.' });
      return;
    }

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }

    const user = await db.getUserByResetToken(token);
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired reset token.' });
      return;
    }

    const password_hash = await hashPassword(newPassword);
    await db.updateUser(user.id, {
      password_hash,
      reset_token: undefined,
      reset_token_expires: undefined,
      failed_login_attempts: 0,
      locked_until: undefined,
    });

    // Invalidate all active sessions for this user
    await db.deleteSessionsByUserId(user.id);

    res.json({ message: 'Password has been successfully updated. You may now log in.' });
  } catch (err) {
    res.status(500).json({ error: 'Server error resetting password.' });
  }
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Unauthorized.' });
    return;
  }
  res.json({ user: req.user });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { name, avatar_url } = req.body;
    const updates: any = {};
    if (name) updates.name = name.trim();
    if (avatar_url) updates.avatar_url = avatar_url.trim();

    const updated = await db.updateUser(req.user.id, updates);
    res.json({
      message: 'Profile updated.',
      user: {
        id: updated!.id,
        name: updated!.name,
        email: updated!.email,
        avatar_url: updated!.avatar_url,
        email_verified: updated!.email_verified,
        created_at: updated!.created_at,
      },
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
}

export async function changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const parseResult = changePasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.errors[0].message });
      return;
    }

    const user = await db.getUserById(req.user.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const isMatch = await comparePassword(parseResult.data.currentPassword, user.password_hash);
    if (!isMatch) {
      res.status(400).json({ error: 'Incorrect current password.' });
      return;
    }

    const newHash = await hashPassword(parseResult.data.newPassword);
    await db.updateUser(user.id, { password_hash: newHash });

    res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password.' });
  }
}

export async function deleteAccount(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    await db.deleteUser(req.user.id);
    res.clearCookie('refreshToken');
    res.json({ message: 'Account and associated data deleted permanently.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete account.' });
  }
}
