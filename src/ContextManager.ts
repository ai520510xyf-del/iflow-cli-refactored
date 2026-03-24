/**
 * iFlow CLI - ContextManager 模块
 * 从 bundle 重构的可运行版本
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';

// ============================================================================
// 上下文消息类型
// ============================================================================

export interface ContextMessage {
    role: 'user' | 'assistant' | 'system' | 'tool';
    content: string | ContextContent[];
    tokenCount?: number;
    timestamp: number;
    metadata?: Record<string, any>;
}

export interface ContextContent {
    type: 'text' | 'image' | 'function_call' | 'function_response';
    text?: string;
    mimeType?: string;
    data?: string;
}

// ============================================================================
// 上下文统计
// ============================================================================

export interface ContextStats {
    totalMessages: number;
    totalTokens: number;
    systemTokens: number;
    userTokens: number;
    assistantTokens: number;
    toolTokens: number;
    lastUpdated: number;
}

// ============================================================================
// 上下文限制
// ============================================================================

export interface ContextLimits {
    maxTokens: number;
    maxMessages: number;
    reservedTokens: number;  // 为响应保留的 token
}

// ============================================================================
// 默认上下文限制
// ============================================================================

const DEFAULT_CONTEXT_LIMITS: ContextLimits = {
    maxTokens: 200000,
    maxMessages: 1000,
    reservedTokens: 8192,
};

// ============================================================================
// 上下文文件
// ============================================================================

export interface ContextFile {
    path: string;
    content: string;
    tokenCount: number;
    lastModified: number;
}

// ============================================================================
// ContextManager 类
// ============================================================================

export class ContextManager {
    private messages: ContextMessage[] = [];
    private systemPrompt: string = '';
    private contextFiles: Map<string, ContextFile> = new Map();
    private limits: ContextLimits;
    private stats: ContextStats;

    constructor(limits?: Partial<ContextLimits>) {
        this.limits = { ...DEFAULT_CONTEXT_LIMITS, ...limits };
        this.stats = {
            totalMessages: 0,
            totalTokens: 0,
            systemTokens: 0,
            userTokens: 0,
            assistantTokens: 0,
            toolTokens: 0,
            lastUpdated: Date.now(),
        };
    }

    // ============ 消息管理 ============

    addMessage(message: Omit<ContextMessage, 'timestamp'>): void {
        const fullMessage: ContextMessage = {
            ...message,
            timestamp: Date.now(),
        };

        // 计算 token 数量
        if (!fullMessage.tokenCount) {
            fullMessage.tokenCount = this.estimateTokens(fullMessage.content);
        }

        this.messages.push(fullMessage);
        this.updateStats(fullMessage);

        // 检查是否需要压缩
        if (this.needsCompression()) {
            this.autoCompress();
        }
    }

    addUserMessage(content: string | ContextContent[]): void {
        this.addMessage({ role: 'user', content });
    }

    addAssistantMessage(content: string | ContextContent[], metadata?: Record<string, any>): void {
        this.addMessage({ role: 'assistant', content, metadata });
    }

    addSystemMessage(content: string): void {
        this.addMessage({ role: 'system', content });
    }

    addToolMessage(content: string): void {
        this.addMessage({ role: 'tool', content });
    }

    getMessages(): ContextMessage[] {
        return [...this.messages];
    }

    getLastMessage(): ContextMessage | null {
        return this.messages.length > 0 ? this.messages[this.messages.length - 1] : null;
    }

    clearMessages(): void {
        this.messages = [];
        this.resetStats();
    }

    // ============ 系统提示词 ============

    setSystemPrompt(prompt: string): void {
        this.systemPrompt = prompt;
        this.stats.systemTokens = this.estimateTokens(prompt);
    }

    getSystemPrompt(): string {
        return this.systemPrompt;
    }

    prependToSystemPrompt(content: string): void {
        this.systemPrompt = content + '\n\n' + this.systemPrompt;
        this.stats.systemTokens = this.estimateTokens(this.systemPrompt);
    }

    appendToSystemPrompt(content: string): void {
        this.systemPrompt = this.systemPrompt + '\n\n' + content;
        this.stats.systemTokens = this.estimateTokens(this.systemPrompt);
    }

    // ============ 上下文文件 ============

    async loadContextFile(filePath: string): Promise<ContextFile | null> {
        try {
            const content = await fs.readFile(filePath, 'utf-8');
            const stats = await fs.stat(filePath);

            const contextFile: ContextFile = {
                path: filePath,
                content,
                tokenCount: this.estimateTokens(content),
                lastModified: stats.mtimeMs,
            };

            this.contextFiles.set(filePath, contextFile);
            return contextFile;
        } catch (error) {
            console.error(`Failed to load context file ${filePath}:`, error);
            return null;
        }
    }

    unloadContextFile(filePath: string): boolean {
        return this.contextFiles.delete(filePath);
    }

    getContextFiles(): ContextFile[] {
        return Array.from(this.contextFiles.values());
    }

    // ============ Token 统计 ============

    getTotalTokens(): number {
        return this.stats.totalTokens + this.stats.systemTokens;
    }

    getRemainingTokens(): number {
        return this.limits.maxTokens - this.limits.reservedTokens - this.getTotalTokens();
    }

    getTokenUsagePercent(): number {
        const available = this.limits.maxTokens - this.limits.reservedTokens;
        return (this.getTotalTokens() / available) * 100;
    }

    getStats(): ContextStats {
        return { ...this.stats };
    }

    private updateStats(message: ContextMessage): void {
        this.stats.totalMessages++;
        this.stats.totalTokens += message.tokenCount || 0;
        this.stats.lastUpdated = Date.now();

        switch (message.role) {
            case 'user':
                this.stats.userTokens += message.tokenCount || 0;
                break;
            case 'assistant':
                this.stats.assistantTokens += message.tokenCount || 0;
                break;
            case 'tool':
                this.stats.toolTokens += message.tokenCount || 0;
                break;
        }
    }

    private resetStats(): void {
        this.stats = {
            totalMessages: 0,
            totalTokens: 0,
            systemTokens: this.stats.systemTokens, // 保留系统提示词
            userTokens: 0,
            assistantTokens: 0,
            toolTokens: 0,
            lastUpdated: Date.now(),
        };
    }

    // ============ Token 估算 ============

    estimateTokens(content: string | ContextContent[]): number {
        if (typeof content === 'string') {
            // 简单估算：英文约 4 字符 = 1 token，中文约 2 字符 = 1 token
            const chineseChars = (content.match(/[\u4e00-\u9fa5]/g) || []).length;
            const otherChars = content.length - chineseChars;
            return Math.ceil(chineseChars / 2 + otherChars / 4);
        }

        return content.reduce((total, part) => {
            if (part.type === 'text' && part.text) {
                return total + this.estimateTokens(part.text);
            }
            // 图片等非文本内容按固定 token 计算
            return total + 100;
        }, 0);
    }

    // ============ 压缩功能 ============

    needsCompression(): boolean {
        return (
            this.getTotalTokens() > this.limits.maxTokens * 0.9 ||
            this.messages.length > this.limits.maxMessages
        );
    }

    autoCompress(): void {
        if (this.messages.length < 10) return;

        // 保留最近的消息
        const keepRecent = 6;
        const toCompress = this.messages.slice(0, -keepRecent);

        if (toCompress.length === 0) return;

        // 生成摘要消息
        const summary = this.generateSummary(toCompress);
        const summaryMessage: ContextMessage = {
            role: 'system',
            content: `[Previous context compressed]\n${summary}`,
            tokenCount: this.estimateTokens(summary),
            timestamp: Date.now(),
        };

        // 替换旧消息
        this.messages = [summaryMessage, ...this.messages.slice(-keepRecent)];
        this.recalculateStats();
    }

    private generateSummary(messages: ContextMessage[]): string {
        const userCount = messages.filter(m => m.role === 'user').length;
        const assistantCount = messages.filter(m => m.role === 'assistant').length;
        const toolCount = messages.filter(m => m.role === 'tool').length;

        let summary = `Compressed ${userCount} user messages, ${assistantCount} assistant messages`;
        if (toolCount > 0) {
            summary += `, ${toolCount} tool calls`;
        }

        return summary;
    }

    private recalculateStats(): void {
        this.resetStats();
        for (const message of this.messages) {
            this.updateStats(message);
        }
    }

    // ============ 导出功能 ============

    exportForAPI(): Array<{ role: string; content: string | ContextContent[] }> {
        const result: Array<{ role: string; content: string | ContextContent[] }> = [];

        // 添加系统提示词
        if (this.systemPrompt) {
            result.push({ role: 'system', content: this.systemPrompt });
        }

        // 添加上下文文件
        for (const file of this.contextFiles.values()) {
            result.push({
                role: 'system',
                content: `Context from file ${file.path}:\n${file.content}`,
            });
        }

        // 添加消息
        for (const message of this.messages) {
            result.push({
                role: message.role,
                content: message.content,
            });
        }

        return result;
    }

    // ============ 配置 ============

    setLimits(limits: Partial<ContextLimits>): void {
        this.limits = { ...this.limits, ...limits };
    }

    getLimits(): ContextLimits {
        return { ...this.limits };
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalContextManager: ContextManager | null = null;

export function getContextManager(): ContextManager {
    if (!globalContextManager) {
        globalContextManager = new ContextManager();
    }
    return globalContextManager;
}

export function resetContextManager(): void {
    globalContextManager = null;
}

export function createContextManager(limits?: Partial<ContextLimits>): ContextManager {
    return new ContextManager(limits);
}
