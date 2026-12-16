/**
 * socketService.ts
 * Real-time layer using Socket.IO client.
 * Provides exponential-backoff reconnect, typed event subscription,
 * and connection status tracking.
 */

import { io as ioClient, Socket } from 'socket.io-client';
import { API_ORIGIN } from './api.js';

type SocketEventHandler = (data: unknown) => void;
export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

class SocketService {
  private socket: Socket | null = null;
  private handlers = new Map<string, Set<SocketEventHandler>>();
  private statusHandlers = new Set<(s: ConnectionStatus) => void>();
  private status: ConnectionStatus = 'offline';

  // ── Public API ────────────────────────────────────────────

  connect(token: string) {
    if (this.socket?.connected) return;

    // Disconnect existing socket cleanly before reconnecting
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }

    this.socket = ioClient(API_ORIGIN || '/', {
      path: '/socket.io/',
      query: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 30_000,
      randomizationFactor: 0.5,
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      this._setStatus('connected');
      this._emit('ws:connected', {});
    });

    this.socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') {
        this._setStatus('offline');
      } else {
        this._setStatus('reconnecting');
      }
      this._emit('ws:disconnected', { reason });
    });

    this.socket.on('connect_error', () => {
      this._setStatus('reconnecting');
    });

    this.socket.onAny((event: string, data: unknown) => {
      this._emit(event, data);
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this._setStatus('offline');
  }

  send(event: string, data: Record<string, unknown> = {}) {
    return this.socket?.emit(event, data) ?? false;
  }

  on(event: string, handler: SocketEventHandler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
    return () => this.off(event, handler);
  }

  off(event: string, handler: SocketEventHandler) {
    this.handlers.get(event)?.delete(handler);
  }

  onStatusChange(handler: (s: ConnectionStatus) => void) {
    this.statusHandlers.add(handler);
    handler(this.status); // immediately emit current status
    return () => this.statusHandlers.delete(handler);
  }

  getStatus(): ConnectionStatus { return this.status; }

  // ── Private ───────────────────────────────────────────────

  private _emit(event: string, data: unknown) {
    this.handlers.get(event)?.forEach(h => {
      try { h(data); } catch (e) { console.error('[Socket] handler error:', e); }
    });
  }

  private _setStatus(s: ConnectionStatus) {
    if (this.status === s) return;
    this.status = s;
    this.statusHandlers.forEach(h => {
      try { h(s); } catch { /**/ }
    });
  }
}

export const socketService = new SocketService();
