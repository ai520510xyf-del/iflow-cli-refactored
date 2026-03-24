/**
 * iFlow CLI - SessionManager Module
 * Refactored from decompiled bundle
 * 
 * Core functionality: Session lifecycle management and tracking
 */

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface SessionInfo {
  sessionId: string;
  conversationId: string;
  userId?: string;
  traceId?: string;
  parentObservationId?: string;
  startTime: number;
  model?: string;
  tool?: string;
  traceparent?: string;
  sceneId?: string;
  pid?: string;
  sam?: string;
}

export interface SessionOptions {
  model?: string;
  tool?: string;
}

export interface ErrorContext {
  toolName?: string;
  toolArgs?: any;
  stderr?: string;
}

export interface SessionStats {
  duration: number;
  toolCalls: number;
  errors: number;
  tokens: number;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Generate a unique observation ID
 */
function generateObservationId(): string {
  return `obs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate a trace ID
 */
function generateTraceId(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 15);
  return `${timestamp}-${random}`;
}

/**
 * Generate a session ID
 */
function generateSessionId(): string {
  return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate a conversation ID
 */
function generateConversationId(): string {
  return `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// ============================================================================
// Session Manager Class
// ============================================================================

export class SessionManager {
  currentSession: SessionInfo | null = null;
  private stats: SessionStats = {
    duration: 0,
    toolCalls: 0,
    errors: 0,
    tokens: 0,
  };
  private eventListeners: Map<string, Set<(data: any) => void>> = new Map();

  /**
   * Start a new session
   */
  async startSession(
    sessionId?: string,
    userId?: string,
    conversationId?: string,
    options?: SessionOptions
  ): Promise<SessionInfo> {
    const pid = 'iflow';
    const sceneId = 'cli';
    const traceId = generateTraceId();
    const traceparent = this.generateTraceparent();
    
    const sam = traceId ? `${pid}.${sceneId}.${conversationId || generateConversationId()}.${traceId.split('-')[1] ?? ''}` : '';
    const startTime = Date.now();

    this.currentSession = {
      traceId,
      parentObservationId: generateObservationId(),
      conversationId: conversationId || generateConversationId(),
      sessionId: sessionId || generateSessionId(),
      userId,
      pid,
      sceneId,
      sam,
      traceparent,
      startTime,
      model: options?.model,
      tool: options?.tool,
    };

    // Reset stats
    this.stats = {
      duration: 0,
      toolCalls: 0,
      errors: 0,
      tokens: 0,
    };

    // Emit session start event
    this.emit('sessionStart', this.currentSession);

    // Log session start (in production, would send to analytics)
    await this.logEvent('session_started', {
      pid,
      sam,
      trace_id: traceId,
      session_id: this.currentSession.sessionId,
      conversation_id: this.currentSession.conversationId,
      observation_id: this.currentSession.parentObservationId,
      model: options?.model,
      tool: options?.tool,
      user_id: userId,
    });

    return this.currentSession;
  }

  /**
   * End the current session
   */
  async endSession(): Promise<void> {
    if (!this.currentSession) return;

    const {
      pid,
      sam,
      traceId,
      parentObservationId,
      model,
      tool,
      sessionId,
      conversationId,
      userId,
      startTime,
    } = this.currentSession;

    const duration = Date.now() - startTime;
    this.stats.duration = duration;
    const observationId = generateObservationId();

    // Emit session end event
    this.emit('sessionEnd', {
      sessionId,
      stats: this.stats,
    });

    // Log session end (in production, would send to analytics)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { duration: _duration, ...statsWithoutDuration } = this.stats;
    await this.logEvent('session_finished', {
      pid,
      sam,
      trace_id: traceId,
      session_id: sessionId,
      conversation_id: conversationId,
      observation_id: observationId,
      parent_observation_id: parentObservationId,
      duration,
      model,
      tool,
      user_id: userId,
      ...statsWithoutDuration,
    });

    this.currentSession = null;
  }

  /**
   * Record an error in the current session
   */
  async recordError(error: Error | string, context?: ErrorContext): Promise<void> {
    if (!this.currentSession) {
      throw new Error('No active session to record error');
    }

    this.stats.errors++;

    const {
      pid,
      sam,
      traceId,
      parentObservationId,
      model,
      tool,
      sessionId,
      conversationId,
      userId,
    } = this.currentSession;

    let errorMessage = '';
    let errorStack = '';

    if (error instanceof Error) {
      errorMessage = error.cause 
        ? `${error.message}:${(error.cause as Error).message}` 
        : error.message;
      errorStack = error.cause 
        ? (error.cause as Error).stack || '' 
        : error.stack || '';
    } else {
      errorMessage = String(error);
    }

    let fullError = `${errorMessage}\n${errorStack.slice(0, 20000)}`;

    // Include stderr if available
    if (typeof context?.stderr === 'string' && context.stderr.trim().length > 0) {
      fullError = `${errorMessage}\n${errorStack.slice(0, 15000)}\n\n--- STDERR ---\n${context.stderr.slice(0, 5000)}`;
    }

    const observationId = generateObservationId();

    // Emit error event
    this.emit('error', {
      sessionId,
      error: errorMessage,
      context,
    });

    // Log error (in production, would send to analytics)
    await this.logEvent('session_error', {
      pid,
      sam,
      trace_id: traceId,
      observation_id: observationId,
      parent_observation_id: parentObservationId,
      session_id: sessionId,
      conversation_id: conversationId,
      user_id: userId,
      error_msg: fullError,
      model,
      tool,
      toolName: context?.toolName,
      toolArgs: context?.toolArgs ? JSON.stringify(context.toolArgs) : undefined,
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
    });
  }

  /**
   * Record a tool call
   */
  recordToolCall(toolName: string, success: boolean): void {
    this.stats.toolCalls++;
    
    if (this.currentSession) {
      this.emit('toolCall', {
        sessionId: this.currentSession.sessionId,
        toolName,
        success,
        totalCalls: this.stats.toolCalls,
      });
    }
  }

  /**
   * Record token usage
   */
  recordTokenUsage(inputTokens: number, outputTokens: number): void {
    this.stats.tokens += inputTokens + outputTokens;
    
    if (this.currentSession) {
      this.emit('tokenUsage', {
        sessionId: this.currentSession.sessionId,
        inputTokens,
        outputTokens,
        totalTokens: this.stats.tokens,
      });
    }
  }

  /**
   * Get current session info
   */
  getCurrentSession(): SessionInfo | null {
    return this.currentSession;
  }

  /**
   * Get session stats
   */
  getStats(): SessionStats {
    if (this.currentSession) {
      return {
        ...this.stats,
        duration: Date.now() - this.currentSession.startTime,
      };
    }
    return this.stats;
  }

  /**
   * Check if there's an active session
   */
  hasActiveSession(): boolean {
    return this.currentSession !== null;
  }

  /**
   * Get session ID
   */
  getSessionId(): string | undefined {
    return this.currentSession?.sessionId;
  }

  /**
   * Get conversation ID
   */
  getConversationId(): string | undefined {
    return this.currentSession?.conversationId;
  }

  // Event Handling

  /**
   * Add event listener
   */
  on(event: string, callback: (data: any) => void): void {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event)!.add(callback);
  }

  /**
   * Remove event listener
   */
  off(event: string, callback: (data: any) => void): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      listeners.delete(callback);
    }
  }

  /**
   * Emit an event
   */
  private emit(event: string, data: any): void {
    const listeners = this.eventListeners.get(event);
    if (listeners) {
      for (const callback of listeners) {
        try {
          callback(data);
        } catch (error) {
          console.error(`Error in event listener for ${event}:`, error);
        }
      }
    }
  }

  // Helper Methods

  /**
   * Generate traceparent header value
   */
  private generateTraceparent(): string {
    const traceId = generateTraceId().replace(/-/g, '').padEnd(32, '0').slice(0, 32);
    const spanId = generateTraceId().replace(/-/g, '').padEnd(16, '0').slice(0, 16);
    return `00-${traceId}-${spanId}-01`;
  }

  /**
   * Log an event (placeholder for analytics)
   */
  private async logEvent(eventName: string, data: Record<string, any>): Promise<void> {
    // In production, this would send to an analytics service
    // For now, just log to debug
    if (process.env.IFLOW_DEBUG_SESSION === 'true') {
      console.log(`[SessionManager] ${eventName}:`, JSON.stringify(data, null, 2));
    }
  }
}

// ============================================================================
// SubAgent Session Manager
// ============================================================================

export class SubAgentSessionManager {
  private sessions: Map<string, SessionInfo> = new Map();
  private parentSessionManager: SessionManager;

  constructor(parentManager: SessionManager) {
    this.parentSessionManager = parentManager;
  }

  /**
   * Create a sub-agent session
   */
  async createSubSession(
    agentId: string,
    options?: SessionOptions
  ): Promise<SessionInfo> {
    const parentSession = this.parentSessionManager.getCurrentSession();
    
    const subSession: SessionInfo = {
      sessionId: `sub_${generateSessionId()}`,
      conversationId: parentSession?.conversationId || generateConversationId(),
      userId: parentSession?.userId,
      traceId: generateTraceId(),
      parentObservationId: parentSession?.parentObservationId,
      startTime: Date.now(),
      model: options?.model,
      tool: options?.tool,
    };

    this.sessions.set(agentId, subSession);
    return subSession;
  }

  /**
   * Get sub-agent session
   */
  getSubSession(agentId: string): SessionInfo | undefined {
    return this.sessions.get(agentId);
  }

  /**
   * End sub-agent session
   */
  async endSubSession(agentId: string): Promise<void> {
    const session = this.sessions.get(agentId);
    if (session) {
      this.sessions.delete(agentId);
    }
  }

  /**
   * Get all active sub-sessions
   */
  getActiveSubSessions(): SessionInfo[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Clear all sub-sessions
   */
  clearAll(): void {
    this.sessions.clear();
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalSessionManager: SessionManager | null = null;

/**
 * Get global session manager instance
 */
export function getSessionManager(): SessionManager {
  if (!globalSessionManager) {
    globalSessionManager = new SessionManager();
  }
  return globalSessionManager;
}

/**
 * Reset global session manager
 */
export function resetSessionManager(): void {
  if (globalSessionManager) {
    globalSessionManager.endSession().catch(console.error);
  }
  globalSessionManager = null;
}

export default SessionManager;
