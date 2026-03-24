/**
 * iFlow CLI - ResourceMonitor 模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 资源使用统计
// ============================================================================

export interface ResourceUsage {
    tokenCount: number;
    requestCount: number;
    toolCallCount: number;
    startTime: number;
}

// ============================================================================
// 资源限制
// ============================================================================

export interface ResourceLimits {
    maxTokens: number;
    maxRequests: number;
    maxToolCalls: number;
}

// ============================================================================
// 默认资源限制
// ============================================================================

const DEFAULT_RESOURCE_LIMITS: ResourceLimits = {
    maxTokens: 200000,
    maxRequests: 1000,
    maxToolCalls: 500,
};

// ============================================================================
// ResourceMonitor 类
// ============================================================================

export class ResourceMonitor {
    private usage: ResourceUsage;
    private limits: ResourceLimits;

    constructor(limits?: Partial<ResourceLimits>) {
        this.limits = { ...DEFAULT_RESOURCE_LIMITS, ...limits };
        this.usage = {
            tokenCount: 0,
            requestCount: 0,
            toolCallCount: 0,
            startTime: Date.now(),
        };
    }

    // ============ Token 追踪 ============

    addTokens(count: number): void {
        this.usage.tokenCount += count;

        if (this.usage.tokenCount > this.limits.maxTokens) {
            throw new Error(`Token limit exceeded: ${this.usage.tokenCount} > ${this.limits.maxTokens}`);
        }
    }

    getTokenCount(): number {
        return this.usage.tokenCount;
    }

    getTokenUsagePercent(): number {
        if (this.limits.maxTokens === 0) return 0;
        return (this.usage.tokenCount / this.limits.maxTokens) * 100;
    }

    getRemainingTokens(): number {
        return Math.max(0, this.limits.maxTokens - this.usage.tokenCount);
    }

    // ============ 请求追踪 ============

    incrementRequestCount(): void {
        this.usage.requestCount++;

        if (this.usage.requestCount > this.limits.maxRequests) {
            throw new Error(`Request limit exceeded: ${this.usage.requestCount} > ${this.limits.maxRequests}`);
        }
    }

    getRequestCount(): number {
        return this.usage.requestCount;
    }

    // ============ 工具调用追踪 ============

    incrementToolCallCount(): void {
        this.usage.toolCallCount++;

        if (this.usage.toolCallCount > this.limits.maxToolCalls) {
            throw new Error(`Tool call limit exceeded: ${this.usage.toolCallCount} > ${this.limits.maxToolCalls}`);
        }
    }

    getToolCallCount(): number {
        return this.usage.toolCallCount;
    }

    // ============ 使用统计 ============

    getUsage(): ResourceUsage {
        return { ...this.usage };
    }

    getUsageSummary(): string {
        const elapsed = Date.now() - this.usage.startTime;
        const minutes = Math.floor(elapsed / 60000);
        const seconds = Math.floor((elapsed % 60000) / 1000);

        return `Tokens: ${this.usage.tokenCount.toLocaleString()} / ${this.limits.maxTokens.toLocaleString()} (${this.getTokenUsagePercent().toFixed(1)}%), ` +
            `Requests: ${this.usage.requestCount}, ` +
            `Tools: ${this.usage.toolCallCount}, ` +
            `Duration: ${minutes}m ${seconds}s`;
    }

    // ============ 限制管理 ============

    setLimits(limits: Partial<ResourceLimits>): void {
        this.limits = { ...this.limits, ...limits };
    }

    getLimits(): ResourceLimits {
        return { ...this.limits };
    }

    // ============ 重置 ============

    reset(): void {
        this.usage = {
            tokenCount: 0,
            requestCount: 0,
            toolCallCount: 0,
            startTime: Date.now(),
        };
    }

    // ============ 检查 ============

    isTokenLimitExceeded(): boolean {
        return this.usage.tokenCount >= this.limits.maxTokens;
    }

    isRequestLimitExceeded(): boolean {
        return this.usage.requestCount >= this.limits.maxRequests;
    }

    isToolCallLimitExceeded(): boolean {
        return this.usage.toolCallCount >= this.limits.maxToolCalls;
    }

    isAnyLimitExceeded(): boolean {
        return this.isTokenLimitExceeded() ||
            this.isRequestLimitExceeded() ||
            this.isToolCallLimitExceeded();
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalResourceMonitor: ResourceMonitor | null = null;

export function getResourceMonitor(): ResourceMonitor {
    if (!globalResourceMonitor) {
        globalResourceMonitor = new ResourceMonitor();
    }
    return globalResourceMonitor;
}

export function resetResourceMonitor(): void {
    globalResourceMonitor = null;
}

export function createResourceMonitor(limits?: Partial<ResourceLimits>): ResourceMonitor {
    return new ResourceMonitor(limits);
}
