/**
 * iFlow CLI - I18n 国际化模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 语言定义
// ============================================================================

export type Language = 'en' | 'zh';

// ============================================================================
// 翻译消息类型
// ============================================================================

export interface TranslationMessages {
    [key: string]: string | TranslationMessages;
}

// ============================================================================
// 英文翻译
// ============================================================================

const enUS: TranslationMessages = {
    // 通用
    common: {
        yes: 'Yes',
        no: 'No',
        cancel: 'Cancel',
        confirm: 'Confirm',
        save: 'Save',
        delete: 'Delete',
        edit: 'Edit',
        close: 'Close',
        loading: 'Loading...',
        error: 'Error',
        success: 'Success',
        warning: 'Warning',
        info: 'Info',
    },
    // 认证
    auth: {
        loginRequired: 'Please login first',
        loginSuccess: 'Login successful',
        logoutSuccess: 'Logout successful',
        tokenExpired: 'Token has expired',
        invalidToken: 'Invalid token',
        authenticationFailed: 'Authentication failed',
    },
    // 配置
    config: {
        saved: 'Configuration saved',
        loaded: 'Configuration loaded',
        notFound: 'Configuration not found',
        invalid: 'Invalid configuration',
    },
    // 工具
    tools: {
        readFile: 'Read file',
        writeFile: 'Write file',
        editFile: 'Edit file',
        runCommand: 'Run command',
        searchContent: 'Search content',
        notFound: 'Tool not found',
        executionError: 'Tool execution error',
        permissionDenied: 'Permission denied',
    },
    // 会话
    session: {
        started: 'Session started',
        ended: 'Session ended',
        saved: 'Session saved',
        restored: 'Session restored',
        notFound: 'Session not found',
    },
    // 错误
    errors: {
        unknown: 'An unknown error occurred',
        network: 'Network error',
        fileNotFound: 'File not found',
        permissionDenied: 'Permission denied',
        invalidInput: 'Invalid input',
        timeout: 'Operation timed out',
    },
};

// ============================================================================
// 中文翻译
// ============================================================================

const zhCN: TranslationMessages = {
    // 通用
    common: {
        yes: '是',
        no: '否',
        cancel: '取消',
        confirm: '确认',
        save: '保存',
        delete: '删除',
        edit: '编辑',
        close: '关闭',
        loading: '加载中...',
        error: '错误',
        success: '成功',
        warning: '警告',
        info: '信息',
    },
    // 认证
    auth: {
        loginRequired: '请先登录',
        loginSuccess: '登录成功',
        logoutSuccess: '登出成功',
        tokenExpired: '令牌已过期',
        invalidToken: '无效的令牌',
        authenticationFailed: '认证失败',
    },
    // 配置
    config: {
        saved: '配置已保存',
        loaded: '配置已加载',
        notFound: '配置未找到',
        invalid: '配置无效',
    },
    // 工具
    tools: {
        readFile: '读取文件',
        writeFile: '写入文件',
        editFile: '编辑文件',
        runCommand: '运行命令',
        searchContent: '搜索内容',
        notFound: '工具未找到',
        executionError: '工具执行错误',
        permissionDenied: '权限被拒绝',
    },
    // 会话
    session: {
        started: '会话已开始',
        ended: '会话已结束',
        saved: '会话已保存',
        restored: '会话已恢复',
        notFound: '会话未找到',
    },
    // 错误
    errors: {
        unknown: '发生未知错误',
        network: '网络错误',
        fileNotFound: '文件未找到',
        permissionDenied: '权限被拒绝',
        invalidInput: '输入无效',
        timeout: '操作超时',
    },
};

// ============================================================================
// I18n 类
// ============================================================================

export class I18nImpl {
    private language: Language = 'en';
    private messages: Record<Language, TranslationMessages> = {
        en: enUS,
        zh: zhCN,
    };

    /**
     * 设置语言
     */
    setLanguage(lang: Language): void {
        this.language = lang;
    }

    /**
     * 获取当前语言
     */
    getLanguage(): Language {
        return this.language;
    }

    /**
     * 获取翻译
     * @param key - 翻译键，支持点分隔符，如 'common.yes'
     * @param params - 插值参数
     */
    t(key: string, params?: Record<string, string | number>): string {
        const keys = key.split('.');
        let value: any = this.messages[this.language];

        for (const k of keys) {
            if (value && typeof value === 'object' && k in value) {
                value = value[k];
            } else {
                // 回退到英文
                value = this.messages.en;
                for (const fallbackKey of keys) {
                    if (value && typeof value === 'object' && fallbackKey in value) {
                        value = value[fallbackKey];
                    } else {
                        return key; // 返回键本身作为默认值
                    }
                }
                break;
            }
        }

        if (typeof value !== 'string') {
            return key;
        }

        // 处理插值
        if (params) {
            return value.replace(/\{\{(\w+)\}\}/g, (_, paramKey) => {
                return String(params[paramKey] ?? `{{${paramKey}}}`);
            });
        }

        return value;
    }

    /**
     * 检查是否有翻译
     */
    has(key: string): boolean {
        const keys = key.split('.');
        let value: any = this.messages[this.language];

        for (const k of keys) {
            if (value && typeof value === 'object' && k in value) {
                value = value[k];
            } else {
                return false;
            }
        }

        return typeof value === 'string';
    }

    /**
     * 添加自定义翻译
     */
    addTranslations(lang: Language, translations: TranslationMessages): void {
        this.messages[lang] = {
            ...this.messages[lang] || {},
            ...translations,
        };
    }
}

// ============================================================================
// 单例实例
// ============================================================================

let i18nInstance: I18nImpl | null = null;

/**
 * 获取 I18n 实例
 */
export function getI18n(): I18nImpl {
    if (!i18nInstance) {
        i18nInstance = new I18nImpl();
    }
    return i18nInstance;
}

/**
 * 创建新的 I18n 实例
 */
export function createI18n(language: Language = 'en'): I18nImpl {
    const instance = new I18nImpl();
    instance.setLanguage(language);
    return instance;
}

// ============================================================================
// 便捷导出
// ============================================================================

/**
 * 翻译函数（全局）
 */
export const t = (key: string, params?: Record<string, string | number>): string => {
    return getI18n().t(key, params);
};

// 默认导出
export default I18nImpl;
