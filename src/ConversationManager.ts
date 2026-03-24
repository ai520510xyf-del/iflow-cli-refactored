/**
 * iFlow CLI - ConversationManager 模块
 * 从 bundle 重构的可运行版本
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

// ============================================================================
// 消息类型定义
// ============================================================================

export interface Message {
    id: string;
    role: 'user' | 'assistant' | 'system' | 'tool';
    content: string | MessageContent[];
    timestamp: number;
    metadata?: {
        model?: string;
        tokens?: number;
        toolCalls?: ToolCall[];
        toolCallId?: string;
    };
}

export interface MessageContent {
    type: 'text' | 'image' | 'function_call' | 'function_response';
    text?: string;
    mimeType?: string;
    data?: string;
    functionCall?: {
        name: string;
        args: Record<string, any>;
    };
    functionResponse?: {
        id: string;
        name: string;
        response: {
            success: boolean;
            output?: string;
            error?: string;
        };
    };
}

export interface ToolCall {
    id: string;
    name: string;
    args: Record<string, any>;
}

// ============================================================================
// 会话状态定义
// ============================================================================

export interface ConversationState {
    sessionId: string;
    projectId: string;
    messages: Message[];
    createdAt: number;
    lastActivity: number;
    metadata?: {
        model?: string;
        totalTokens?: number;
        turnCount?: number;
        tags?: string[];
    };
}

// ============================================================================
// 会话存储接口
// ============================================================================

export interface SessionStorage {
    saveSession(state: ConversationState): Promise<void>;
    loadSession(sessionId: string): Promise<ConversationState | null>;
    deleteSession(sessionId: string): Promise<boolean>;
    listSessions(projectId?: string): Promise<ConversationState[]>;
    cleanupExpiredSessions(thresholdDays?: number): Promise<number>;
}

// ============================================================================
// 文件系统会话存储
// ============================================================================

export class FileSessionStorage implements SessionStorage {
    private sessionsDir: string;
    private cleanupThresholdDays: number = 7;

    constructor(sessionsDir?: string) {
        this.sessionsDir = sessionsDir || path.join(os.homedir(), '.iflow', 'sessions');
    }

    getSessionsDir(): string {
        return this.sessionsDir;
    }

    getSessionPath(sessionId: string): string {
        return path.join(this.sessionsDir, `${sessionId}.json`);
    }

    async ensureSessionsDir(): Promise<void> {
        try {
            await fs.mkdir(this.sessionsDir, { recursive: true });
        } catch (error: any) {
            if (error.code !== 'EEXIST') {
                throw error;
            }
        }
    }

    async saveSession(state: ConversationState): Promise<void> {
        await this.ensureSessionsDir();
        const sessionPath = this.getSessionPath(state.sessionId);
        await fs.writeFile(sessionPath, JSON.stringify(state, null, 2));
    }

    async loadSession(sessionId: string): Promise<ConversationState | null> {
        const sessionPath = this.getSessionPath(sessionId);
        try {
            const content = await fs.readFile(sessionPath, 'utf-8');
            return JSON.parse(content);
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                return null;
            }
            throw error;
        }
    }

    async deleteSession(sessionId: string): Promise<boolean> {
        const sessionPath = this.getSessionPath(sessionId);
        try {
            await fs.unlink(sessionPath);
            return true;
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                return false;
            }
            throw error;
        }
    }

    async listSessions(projectId?: string): Promise<ConversationState[]> {
        await this.ensureSessionsDir();
        const files = await fs.readdir(this.sessionsDir);
        const sessions: ConversationState[] = [];

        for (const file of files) {
            if (!file.endsWith('.json')) continue;
            try {
                const content = await fs.readFile(
                    path.join(this.sessionsDir, file),
                    'utf-8'
                );
                const state: ConversationState = JSON.parse(content);
                if (!projectId || state.projectId === projectId) {
                    sessions.push(state);
                }
            } catch (error) {
                console.warn(`Failed to load session file ${file}:`, error);
            }
        }

        return sessions.sort((a, b) => b.lastActivity - a.lastActivity);
    }

    async cleanupExpiredSessions(thresholdDays: number = this.cleanupThresholdDays): Promise<number> {
        try {
            const sessions = await this.listSessions();
            const now = Date.now();
            const thresholdMs = thresholdDays * 24 * 60 * 60 * 1000;
            let cleanedCount = 0;

            for (const session of sessions) {
                const lastActivity = new Date(session.lastActivity).getTime();
                if (now - lastActivity > thresholdMs) {
                    await this.deleteSession(session.sessionId);
                    cleanedCount++;
                    console.debug(`[SessionStorage] Cleaned up expired session: ${session.sessionId}`);
                }
            }

            return cleanedCount;
        } catch (error) {
            console.warn('[SessionStorage] Failed to cleanup expired sessions:', error);
            return 0;
        }
    }
}

// ============================================================================
// ConversationManager 类
// ============================================================================

export class ConversationManager {
    private storage: SessionStorage;
    private currentSession: ConversationState | null = null;
    private maxMessages: number = 1000;
    private maxTokens: number = 200000;
    private compressionThreshold: number = 0.8;

    constructor(storage?: SessionStorage) {
        this.storage = storage || new FileSessionStorage();
    }

    // ============ 会话管理 ============

    async createSession(projectId: string): Promise<ConversationState> {
        const sessionId = this.generateSessionId();
        const now = Date.now();

        this.currentSession = {
            sessionId,
            projectId,
            messages: [],
            createdAt: now,
            lastActivity: now,
            metadata: {
                turnCount: 0,
                tags: [],
            },
        };

        await this.storage.saveSession(this.currentSession);
        return this.currentSession;
    }

    async loadSession(sessionId: string): Promise<ConversationState | null> {
        const session = await this.storage.loadSession(sessionId);
        if (session) {
            this.currentSession = session;
            session.lastActivity = Date.now();
            await this.storage.saveSession(session);
        }
        return session;
    }

    async saveCurrentSession(): Promise<void> {
        if (this.currentSession) {
            this.currentSession.lastActivity = Date.now();
            await this.storage.saveSession(this.currentSession);
        }
    }

    getCurrentSession(): ConversationState | null {
        return this.currentSession;
    }

    getSessionId(): string | null {
        return this.currentSession?.sessionId || null;
    }

    // ============ 消息管理 ============

    addMessage(message: Omit<Message, 'id' | 'timestamp'>): Message {
        if (!this.currentSession) {
            throw new Error('No active session. Create a session first.');
        }

        const fullMessage: Message = {
            ...message,
            id: this.generateMessageId(),
            timestamp: Date.now(),
        };

        this.currentSession.messages.push(fullMessage);
        this.currentSession.lastActivity = Date.now();

        if (this.currentSession.metadata) {
            this.currentSession.metadata.turnCount =
                (this.currentSession.metadata.turnCount || 0) + 1;
        }

        return fullMessage;
    }

    addUserMessage(content: string | MessageContent[]): Message {
        return this.addMessage({ role: 'user', content });
    }

    addAssistantMessage(
        content: string | MessageContent[],
        metadata?: Message['metadata']
    ): Message {
        return this.addMessage({ role: 'assistant', content, metadata });
    }

    addSystemMessage(content: string): Message {
        return this.addMessage({ role: 'system', content });
    }

    addToolMessage(
        content: string,
        toolCallId: string,
        toolName?: string
    ): Message {
        return this.addMessage({
            role: 'tool',
            content,
            metadata: { toolCallId },
        });
    }

    getMessages(): Message[] {
        return this.currentSession?.messages || [];
    }

    getLastMessage(): Message | null {
        const messages = this.getMessages();
        return messages.length > 0 ? messages[messages.length - 1] : null;
    }

    getMessagesByRole(role: Message['role']): Message[] {
        return this.getMessages().filter((m) => m.role === role);
    }

    // ============ 历史管理 ============

    async listSessions(projectId?: string): Promise<ConversationState[]> {
        return this.storage.listSessions(projectId);
    }

    async deleteSession(sessionId: string): Promise<boolean> {
        if (this.currentSession?.sessionId === sessionId) {
            this.currentSession = null;
        }
        return this.storage.deleteSession(sessionId);
    }

    async cleanupExpiredSessions(thresholdDays?: number): Promise<number> {
        return this.storage.cleanupExpiredSessions(thresholdDays);
    }

    clearCurrentSession(): void {
        if (this.currentSession) {
            this.currentSession.messages = [];
            this.currentSession.lastActivity = Date.now();
        }
    }

    // ============ 压缩和摘要 ============

    needsCompression(): boolean {
        if (!this.currentSession) return false;

        const messageCount = this.currentSession.messages.length;
        const tokenCount = this.currentSession.metadata?.totalTokens || 0;

        return (
            messageCount > this.maxMessages * this.compressionThreshold ||
            tokenCount > this.maxTokens * this.compressionThreshold
        );
    }

    async compressHistory(
        summarizer?: (messages: Message[]) => Promise<string>
    ): Promise<void> {
        if (!this.currentSession || this.currentSession.messages.length < 10) {
            return;
        }

        const messages = this.currentSession.messages;
        const keepRecent = 6; // 保留最近的消息
        const toCompress = messages.slice(0, -keepRecent);

        if (toCompress.length === 0) return;

        let summary: string;
        if (summarizer) {
            summary = await summarizer(toCompress);
        } else {
            // 简单压缩：生成基础摘要
            const userMessages = toCompress.filter((m) => m.role === 'user');
            const assistantMessages = toCompress.filter(
                (m) => m.role === 'assistant'
            );
            summary = `[Previous conversation compressed: ${userMessages.length} user messages, ${assistantMessages.length} assistant messages]`;
        }

        // 用摘要替换旧消息
        const summaryMessage: Message = {
            id: this.generateMessageId(),
            role: 'system',
            content: `Previous Conversation Compressed:\n${summary}`,
            timestamp: Date.now(),
        };

        this.currentSession.messages = [
            summaryMessage,
            ...messages.slice(-keepRecent),
        ];
        this.currentSession.lastActivity = Date.now();

        await this.storage.saveSession(this.currentSession);
    }

    // ============ 导出功能 ============

    exportToJSON(): string {
        if (!this.currentSession) {
            throw new Error('No active session to export.');
        }
        return JSON.stringify(this.currentSession, null, 2);
    }

    exportToMarkdown(): string {
        if (!this.currentSession) {
            throw new Error('No active session to export.');
        }

        const lines: string[] = [
            `# Conversation: ${this.currentSession.sessionId}`,
            `Project: ${this.currentSession.projectId}`,
            `Created: ${new Date(this.currentSession.createdAt).toISOString()}`,
            `Last Activity: ${new Date(this.currentSession.lastActivity).toISOString()}`,
            '',
            '---',
            '',
        ];

        for (const message of this.currentSession.messages) {
            const roleEmoji = {
                user: '👤',
                assistant: '🤖',
                system: '⚙️',
                tool: '🔧',
            }[message.role];

            const timestamp = new Date(message.timestamp).toLocaleTimeString();

            lines.push(`### ${roleEmoji} ${message.role} [${timestamp}]`);
            lines.push('');

            if (typeof message.content === 'string') {
                lines.push(message.content);
            } else {
                for (const part of message.content) {
                    if (part.type === 'text' && part.text) {
                        lines.push(part.text);
                    } else if (part.type === 'function_call') {
                        lines.push(
                            `**Tool Call:** ${part.functionCall?.name}`
                        );
                        lines.push(
                            '```json',
                            JSON.stringify(part.functionCall?.args, null, 2),
                            '```'
                        );
                    } else if (part.type === 'function_response') {
                        lines.push(`**Tool Response:** ${part.functionResponse?.name}`);
                        lines.push(
                            '```',
                            part.functionResponse?.response?.output || '',
                            '```'
                        );
                    }
                }
            }
            lines.push('');
            lines.push('---');
            lines.push('');
        }

        return lines.join('\n');
    }

    // ============ 工具方法 ============

    private generateSessionId(): string {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 8);
        return `session_${timestamp}_${random}`;
    }

    private generateMessageId(): string {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 6);
        return `msg_${timestamp}_${random}`;
    }

    // ============ 配置 ============

    setMaxMessages(max: number): void {
        this.maxMessages = max;
    }

    setMaxTokens(max: number): void {
        this.maxTokens = max;
    }

    setCompressionThreshold(threshold: number): void {
        this.compressionThreshold = Math.min(1, Math.max(0, threshold));
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalConversationManager: ConversationManager | null = null;

export function getConversationManager(): ConversationManager {
    if (!globalConversationManager) {
        globalConversationManager = new ConversationManager();
    }
    return globalConversationManager;
}

export function resetConversationManager(): void {
    globalConversationManager = null;
}

export function createConversationManager(storage?: SessionStorage): ConversationManager {
    return new ConversationManager(storage);
}
