/**
 * iFlow CLI - AuthService 模块
 * 从 bundle 重构的可运行版本
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import * as crypto from 'node:crypto';

// ============================================================================
// 认证类型枚举
// ============================================================================

export enum AuthType {
    /** OAuth iFlow 登录 */
    LOGIN_WITH_IFLOW = 'oauth-iflow',
    /** OAuth AONE 登录 */
    LOGIN_WITH_AONE = 'oauth-aone',
    /** 云 Shell */
    CLOUD_SHELL = 'cloud-shell',
    /** iFlow API Key */
    IFLOW = 'iflow',
    /** AONE API Key */
    AONE = 'aone',
    /** IDEA Lab */
    IDEA_LAB = 'idealab',
    /** OpenAI 兼容 */
    OPENAI_COMPATIBLE = 'openai-compatible',
    /** 无认证 */
    NO_AUTH = 'no_auth',
}

// ============================================================================
// 认证配置接口
// ============================================================================

export interface AuthConfig {
    authType: AuthType;
    apiKey?: string;
    baseUrl?: string;
    projectId?: string;
    token?: string;
    refreshToken?: string;
    expiryDate?: number;
    scopes?: string[];
}

// ============================================================================
// 用户信息接口
// ============================================================================

export interface UserInfo {
    userId: string;
    email?: string;
    name?: string;
    avatarUrl?: string;
    createdAt?: number;
    lastLoginAt?: number;
}

// ============================================================================
// Token 信息接口
// ============================================================================

export interface TokenInfo {
    accessToken: string;
    refreshToken?: string;
    expiryDate: number;
    tokenType: string;
    scopes?: string[];
}

// ============================================================================
// 认证状态
// ============================================================================

export interface AuthState {
    isAuthenticated: boolean;
    authType: AuthType | null;
    userInfo?: UserInfo;
    tokenInfo?: TokenInfo;
    expiresAt?: number;
}

// ============================================================================
// 默认 API 端点
// ============================================================================

export const DEFAULT_ENDPOINTS: Record<string, string> = {
    [AuthType.IDEA_LAB]: 'https://idealab.alibaba-inc.com/api/openai/v1',
    [AuthType.IFLOW]: 'https://apis.iflow.cn/v1',
    [AuthType.AONE]: 'https://apis.aone.alibaba-inc.com/v1',
};

// ============================================================================
// iFlow 认证提供者
// ============================================================================

const IFLOW_AUTH_PROVIDERS: AuthType[] = [AuthType.IFLOW, AuthType.AONE];

// ============================================================================
// AuthService 类
// ============================================================================

export class AuthService {
    private config: AuthConfig;
    private tokenCache: Map<string, TokenInfo> = new Map();
    private configDir: string;

    constructor(config?: Partial<AuthConfig>) {
        this.config = {
            authType: config?.authType || AuthType.NO_AUTH,
            ...config,
        };
        this.configDir = path.join(os.homedir(), '.iflow', 'auth');
    }

    // ============ 认证状态检查 ============

    isAuthenticated(): boolean {
        return this.config.authType !== AuthType.NO_AUTH &&
            (!!this.config.apiKey || !!this.config.token);
    }

    getAuthType(): AuthType {
        return this.config.authType;
    }

    getAuthState(): AuthState {
        return {
            isAuthenticated: this.isAuthenticated(),
            authType: this.config.authType,
            expiresAt: this.config.expiryDate,
        };
    }

    isIFlowAuth(): boolean {
        return IFLOW_AUTH_PROVIDERS.includes(this.config.authType) ||
            this.config.authType === AuthType.LOGIN_WITH_IFLOW;
    }

    // ============ 认证配置 ============

    setAuthType(authType: AuthType): void {
        this.config.authType = authType;
    }

    setApiKey(apiKey: string): void {
        this.config.apiKey = apiKey;
    }

    setBaseUrl(baseUrl: string): void {
        this.config.baseUrl = baseUrl;
    }

    getApiKey(): string | undefined {
        return this.config.apiKey;
    }

    getBaseUrl(): string | undefined {
        if (this.config.baseUrl) {
            return this.config.baseUrl;
        }
        return DEFAULT_ENDPOINTS[this.config.authType];
    }

    // ============ OAuth 认证 ============

    async loginWithOAuth(authType: AuthType.LOGIN_WITH_IFLOW | AuthType.LOGIN_WITH_AONE): Promise<TokenInfo> {
        // OAuth 登录流程
        const tokenInfo = await this.performOAuthLogin(authType);

        this.config.authType = authType;
        this.config.token = tokenInfo.accessToken;
        this.config.refreshToken = tokenInfo.refreshToken;
        this.config.expiryDate = tokenInfo.expiryDate;

        await this.saveAuthConfig();

        return tokenInfo;
    }

    private async performOAuthLogin(_authType: AuthType): Promise<TokenInfo> {
        // 这里是 OAuth 登录的简化实现
        // 实际实现需要打开浏览器进行授权
        throw new Error('OAuth login requires browser interaction. Use /auth command in CLI.');
    }

    // ============ API Key 认证 ============

    async loginWithApiKey(authType: AuthType, apiKey: string, baseUrl?: string): Promise<void> {
        this.config.authType = authType;
        this.config.apiKey = apiKey;
        if (baseUrl) {
            this.config.baseUrl = baseUrl;
        }

        // 验证 API Key
        const isValid = await this.validateApiKey();
        if (!isValid) {
            throw new Error('Invalid API key');
        }

        await this.saveAuthConfig();
    }

    private async validateApiKey(): Promise<boolean> {
        // 简化实现：检查 API Key 格式
        const apiKey = this.config.apiKey;
        if (!apiKey) return false;

        // iFlow API Key 格式检查
        if (this.config.authType === AuthType.IFLOW) {
            return apiKey.length >= 20;
        }

        return apiKey.length > 0;
    }

    // ============ Token 管理 ============

    async getAccessToken(): Promise<string | null> {
        if (this.config.apiKey) {
            return this.config.apiKey;
        }

        if (this.config.token) {
            // 检查 token 是否过期
            if (this.config.expiryDate && Date.now() >= this.config.expiryDate) {
                return await this.refreshAccessToken();
            }
            return this.config.token;
        }

        return null;
    }

    async refreshAccessToken(): Promise<string | null> {
        if (!this.config.refreshToken) {
            return null;
        }

        try {
            // 刷新 token
            const newTokenInfo = await this.performTokenRefresh();
            this.config.token = newTokenInfo.accessToken;
            this.config.expiryDate = newTokenInfo.expiryDate;
            await this.saveAuthConfig();
            return newTokenInfo.accessToken;
        } catch (error) {
            console.error('Failed to refresh token:', error);
            return null;
        }
    }

    private async performTokenRefresh(): Promise<TokenInfo> {
        // 简化实现
        throw new Error('Token refresh not implemented');
    }

    // ============ 认证头生成 ============

    async getAuthHeaders(): Promise<Record<string, string>> {
        const headers: Record<string, string> = {};

        if (this.config.authType === AuthType.IFLOW ||
            this.config.authType === AuthType.LOGIN_WITH_IFLOW) {
            const token = await this.getAccessToken();
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }
        } else if (this.config.authType === AuthType.OPENAI_COMPATIBLE) {
            if (this.config.apiKey) {
                headers['Authorization'] = `Bearer ${this.config.apiKey}`;
            }
        } else if (this.config.apiKey) {
            headers['Authorization'] = `Bearer ${this.config.apiKey}`;
        }

        return headers;
    }

    // ============ 登出 ============

    async logout(): Promise<void> {
        this.config = {
            authType: AuthType.NO_AUTH,
        };
        this.tokenCache.clear();
        await this.clearAuthConfig();
    }

    // ============ 配置持久化 ============

    private async saveAuthConfig(): Promise<void> {
        try {
            await fs.mkdir(this.configDir, { recursive: true });
            const configPath = path.join(this.configDir, 'config.json');

            const saveData = {
                authType: this.config.authType,
                apiKey: this.config.apiKey,
                baseUrl: this.config.baseUrl,
                projectId: this.config.projectId,
                refreshToken: this.config.refreshToken,
                expiryDate: this.config.expiryDate,
            };

            await fs.writeFile(configPath, JSON.stringify(saveData, null, 2));
        } catch (error) {
            console.error('Failed to save auth config:', error);
        }
    }

    async loadAuthConfig(): Promise<void> {
        try {
            const configPath = path.join(this.configDir, 'config.json');
            const content = await fs.readFile(configPath, 'utf-8');
            const data = JSON.parse(content);

            this.config = {
                ...this.config,
                ...data,
            };
        } catch (error: any) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to load auth config:', error);
            }
        }
    }

    private async clearAuthConfig(): Promise<void> {
        try {
            const configPath = path.join(this.configDir, 'config.json');
            await fs.unlink(configPath);
        } catch (error: any) {
            if (error.code !== 'ENOENT') {
                console.error('Failed to clear auth config:', error);
            }
        }
    }

    // ============ 环境变量 ============

    loadFromEnvironment(): void {
        const iflowApiKey = process.env.IFLOW_API_KEY || process.env.IFLOW_API;
        if (iflowApiKey) {
            this.config.authType = AuthType.IFLOW;
            this.config.apiKey = iflowApiKey;
        }

        const openaiApiKey = process.env.OPENAI_API_KEY;
        if (openaiApiKey) {
            this.config.authType = AuthType.OPENAI_COMPATIBLE;
            this.config.apiKey = openaiApiKey;
            this.config.baseUrl = process.env.OPENAI_BASE_URL;
        }

        const baseUrl = process.env.IFLOW_BASE_URL;
        if (baseUrl) {
            this.config.baseUrl = baseUrl;
        }
    }

    // ============ 工具方法 ============

    generateState(): string {
        return crypto.randomBytes(16).toString('hex');
    }

    getConfig(): AuthConfig {
        return { ...this.config };
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalAuthService: AuthService | null = null;

export function getAuthService(): AuthService {
    if (!globalAuthService) {
        globalAuthService = new AuthService();
        globalAuthService.loadFromEnvironment();
    }
    return globalAuthService;
}

export function resetAuthService(): void {
    globalAuthService = null;
}

export function createAuthService(config?: Partial<AuthConfig>): AuthService {
    return new AuthService(config);
}
