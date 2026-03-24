/**
 * iFlow CLI - TelemetryService 模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 遥测事件类型
// ============================================================================

export interface TelemetryEvent {
    name: string;
    timestamp: number;
    properties: Record<string, any>;
    measurements?: Record<string, number>;
}

// ============================================================================
// 遥测配置
// ============================================================================

export interface TelemetryConfig {
    enabled: boolean;
    logUserPrompts: boolean;
    endpoint?: string;
    batchSize: number;
    flushInterval: number;
}

// ============================================================================
// 默认遥测配置
// ============================================================================

const DEFAULT_TELEMETRY_CONFIG: TelemetryConfig = {
    enabled: false,
    logUserPrompts: false,
    batchSize: 10,
    flushInterval: 30000, // 30 seconds
};

// ============================================================================
// TelemetryService 类
// ============================================================================

export class TelemetryService {
    private config: TelemetryConfig;
    private eventQueue: TelemetryEvent[] = [];
    private flushTimer: NodeJS.Timeout | null = null;
    private sessionId: string;

    constructor(config?: Partial<TelemetryConfig>) {
        this.config = { ...DEFAULT_TELEMETRY_CONFIG, ...config };
        this.sessionId = this.generateSessionId();

        if (this.config.enabled) {
            this.startFlushTimer();
        }
    }

    // ============ 事件追踪 ============

    trackEvent(
        name: string,
        properties: Record<string, any> = {},
        measurements?: Record<string, number>
    ): void {
        if (!this.config.enabled) return;

        const event: TelemetryEvent = {
            name,
            timestamp: Date.now(),
            properties: {
                ...properties,
                sessionId: this.sessionId,
            },
            measurements,
        };

        this.eventQueue.push(event);

        if (this.eventQueue.length >= this.config.batchSize) {
            this.flush();
        }
    }

    // ============ 常用事件 ============

    trackCommand(command: string, args?: string[]): void {
        this.trackEvent('command_executed', {
            command,
            args: args?.join(' '),
        });
    }

    trackToolCall(toolName: string, success: boolean, duration?: number): void {
        this.trackEvent('tool_called', {
            toolName,
            success,
        }, duration ? { duration } : undefined);
    }

    trackApiRequest(
        model: string,
        inputTokens: number,
        outputTokens: number,
        success: boolean
    ): void {
        this.trackEvent('api_request', {
            model,
            success,
        }, {
            inputTokens,
            outputTokens,
            totalTokens: inputTokens + outputTokens,
        });
    }

    trackError(errorType: string, message: string, stack?: string): void {
        this.trackEvent('error_occurred', {
            errorType,
            message,
            stack: stack?.substring(0, 500), // Limit stack trace length
        });
    }

    trackUserAction(action: string, details?: Record<string, any>): void {
        if (!this.config.logUserPrompts) {
            // 不记录用户敏感数据
            return;
        }
        this.trackEvent('user_action', {
            action,
            ...details,
        });
    }

    trackSessionStart(): void {
        this.trackEvent('session_started', {
            platform: process.platform,
            nodeVersion: process.version,
        });
    }

    trackSessionEnd(reason: string): void {
        this.trackEvent('session_ended', {
            reason,
            duration: Date.now() - parseInt(this.sessionId.split('_')[1] || '0'),
        });
        this.flush();
    }

    // ============ 配置管理 ============

    setEnabled(enabled: boolean): void {
        this.config.enabled = enabled;
        if (enabled) {
            this.startFlushTimer();
        } else {
            this.stopFlushTimer();
        }
    }

    isEnabled(): boolean {
        return this.config.enabled;
    }

    setLogUserPrompts(enabled: boolean): void {
        this.config.logUserPrompts = enabled;
    }

    isLogUserPromptsEnabled(): boolean {
        return this.config.logUserPrompts;
    }

    // ============ 批处理 ============

    private startFlushTimer(): void {
        if (this.flushTimer) return;

        this.flushTimer = setInterval(() => {
            this.flush();
        }, this.config.flushInterval);
    }

    private stopFlushTimer(): void {
        if (this.flushTimer) {
            clearInterval(this.flushTimer);
            this.flushTimer = null;
        }
    }

    async flush(): Promise<void> {
        if (this.eventQueue.length === 0) return;

        const events = [...this.eventQueue];
        this.eventQueue = [];

        try {
            await this.sendEvents(events);
        } catch (error) {
            console.error('Failed to send telemetry events:', error);
            // 重新加入队列
            this.eventQueue.unshift(...events);
        }
    }

    private async sendEvents(events: TelemetryEvent[]): Promise<void> {
        if (!this.config.endpoint) {
            // 没有配置端点，只记录到本地
            console.debug(`[Telemetry] ${events.length} events recorded locally`);
            return;
        }

        try {
            const response = await fetch(this.config.endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ events }),
            });

            if (!response.ok) {
                throw new Error(`Telemetry endpoint returned ${response.status}`);
            }
        } catch (error) {
            console.error('Failed to send telemetry:', error);
            throw error;
        }
    }

    // ============ 工具方法 ============

    private generateSessionId(): string {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 8);
        return `sess_${timestamp}_${random}`;
    }

    getSessionId(): string {
        return this.sessionId;
    }

    // ============ 清理 ============

    dispose(): void {
        this.stopFlushTimer();
        this.flush();
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalTelemetryService: TelemetryService | null = null;

export function getTelemetryService(): TelemetryService {
    if (!globalTelemetryService) {
        globalTelemetryService = new TelemetryService();
    }
    return globalTelemetryService;
}

export function resetTelemetryService(): void {
    if (globalTelemetryService) {
        globalTelemetryService.dispose();
    }
    globalTelemetryService = null;
}

export function createTelemetryService(config?: Partial<TelemetryConfig>): TelemetryService {
    return new TelemetryService(config);
}
