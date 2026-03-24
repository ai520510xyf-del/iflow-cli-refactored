/**
 * iFlow CLI - Logger 日志模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 日志级别
// ============================================================================

export enum LogLevel {
    DEBUG = 0,
    INFO = 1,
    WARN = 2,
    ERROR = 3,
    SILENT = 4,
}

// ============================================================================
// 日志配置
// ============================================================================

export interface LoggerConfig {
    level?: LogLevel;
    prefix?: string;
    timestamp?: boolean;
    colorize?: boolean;
    outputFile?: string;
}

// ============================================================================
// 颜色代码
// ============================================================================

const COLORS = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
};

// ============================================================================
// Logger 类
// ============================================================================

export class Logger {
    private level: LogLevel;
    private prefix: string;
    private timestamp: boolean;
    private colorize: boolean;

    constructor(config: LoggerConfig = {}) {
        this.level = config.level ?? LogLevel.INFO;
        this.prefix = config.prefix ?? 'iFlow';
        this.timestamp = config.timestamp ?? true;
        this.colorize = config.colorize ?? true;
    }

    /**
     * 设置日志级别
     */
    setLevel(level: LogLevel): void {
        this.level = level;
    }

    /**
     * 获取日志级别
     */
    getLevel(): LogLevel {
        return this.level;
    }

    /**
     * 设置前缀
     */
    setPrefix(prefix: string): void {
        this.prefix = prefix;
    }

    /**
     * 格式化时间戳
     */
    private getTimestamp(): string {
        if (!this.timestamp) return '';
        const now = new Date();
        return `[${now.toISOString()}] `;
    }

    /**
     * 格式化消息
     */
    private formatMessage(level: string, color: string, ...args: any[]): string {
        const timestamp = this.getTimestamp();
        const prefix = this.prefix ? `[${this.prefix}] ` : '';
        
        if (this.colorize) {
            return `${timestamp}${prefix}${color}${level}${COLORS.reset} ${args.join(' ')}`;
        }
        return `${timestamp}${prefix}${level} ${args.join(' ')}`;
    }

    /**
     * 调试日志
     */
    debug(...args: any[]): void {
        if (this.level <= LogLevel.DEBUG) {
            console.debug(this.formatMessage('DEBUG', COLORS.cyan, ...args));
        }
    }

    /**
     * 信息日志
     */
    info(...args: any[]): void {
        if (this.level <= LogLevel.INFO) {
            console.info(this.formatMessage('INFO', COLORS.green, ...args));
        }
    }

    /**
     * 警告日志
     */
    warn(...args: any[]): void {
        if (this.level <= LogLevel.WARN) {
            console.warn(this.formatMessage('WARN', COLORS.yellow, ...args));
        }
    }

    /**
     * 错误日志
     */
    error(...args: any[]): void {
        if (this.level <= LogLevel.ERROR) {
            console.error(this.formatMessage('ERROR', COLORS.red, ...args));
        }
    }

    /**
     * 成功日志
     */
    success(...args: any[]): void {
        if (this.level <= LogLevel.INFO) {
            console.log(this.formatMessage('✓', COLORS.green, ...args));
        }
    }

    /**
     * 失败日志
     */
    fail(...args: any[]): void {
        if (this.level <= LogLevel.ERROR) {
            console.log(this.formatMessage('✗', COLORS.red, ...args));
        }
    }

    /**
     * 创建子日志器
     */
    child(prefix: string): Logger {
        return new Logger({
            level: this.level,
            prefix: `${this.prefix}:${prefix}`,
            timestamp: this.timestamp,
            colorize: this.colorize,
        });
    }

    /**
     * 分组开始
     */
    group(label: string): void {
        if (this.level <= LogLevel.INFO) {
            console.group(this.formatMessage('GROUP', COLORS.blue, label));
        }
    }

    /**
     * 分组结束
     */
    groupEnd(): void {
        if (this.level <= LogLevel.INFO) {
            console.groupEnd();
        }
    }

    /**
     * 计时开始
     */
    time(label: string): void {
        if (this.level <= LogLevel.DEBUG) {
            console.time(`${this.prefix}: ${label}`);
        }
    }

    /**
     * 计时结束
     */
    timeEnd(label: string): void {
        if (this.level <= LogLevel.DEBUG) {
            console.timeEnd(`${this.prefix}: ${label}`);
        }
    }
}

// ============================================================================
// 单例实例
// ============================================================================

let loggerInstance: Logger | null = null;

/**
 * 获取 Logger 实例
 */
export function getLogger(): Logger {
    if (!loggerInstance) {
        loggerInstance = new Logger();
    }
    return loggerInstance;
}

/**
 * 创建新的 Logger 实例
 */
export function createLogger(config: LoggerConfig = {}): Logger {
    return new Logger(config);
}

// ============================================================================
// 便捷导出
// ============================================================================

export const logger = {
    debug: (...args: any[]) => getLogger().debug(...args),
    info: (...args: any[]) => getLogger().info(...args),
    warn: (...args: any[]) => getLogger().warn(...args),
    error: (...args: any[]) => getLogger().error(...args),
    success: (...args: any[]) => getLogger().success(...args),
    fail: (...args: any[]) => getLogger().fail(...args),
    setLevel: (level: LogLevel) => getLogger().setLevel(level),
    child: (prefix: string) => getLogger().child(prefix),
};

export default Logger;
