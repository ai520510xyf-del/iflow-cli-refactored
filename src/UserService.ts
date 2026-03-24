/**
 * iFlow CLI - UserService 模块
 * 从 bundle 重构的可运行版本
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';

// ============================================================================
// 用户数据接口
// ============================================================================

export interface UserData {
    userId: string;
    email?: string;
    name?: string;
    avatarUrl?: string;
    createdAt: number;
    lastLoginAt: number;
    preferences: UserPreferences;
    tier: UserTier;
    usage: UsageStats;
}

export interface UserPreferences {
    language: 'en' | 'zh' | 'ja' | 'ko';
    theme: 'light' | 'dark' | 'auto';
    editor?: string;
    defaultModel?: string;
    autoSave: boolean;
    confirmActions: boolean;
    showTokenUsage: boolean;
    enableTelemetry: boolean;
    customInstructions?: string;
}

export interface UsageStats {
    totalRequests: number;
    totalTokens: number;
    monthlyRequests: number;
    monthlyTokens: number;
    lastResetAt: number;
}

// ============================================================================
// 用户等级
// ============================================================================

export enum UserTier {
    FREE = 'free',
    STANDARD = 'standard',
    ENTERPRISE = 'enterprise',
}

// ============================================================================
// 用户存储接口
// ============================================================================

export interface UserStorage {
    save(user: UserData): Promise<void>;
    load(userId: string): Promise<UserData | null>;
    delete(userId: string): Promise<boolean>;
}

// ============================================================================
// 文件系统用户存储
// ============================================================================

export class FileUserStorage implements UserStorage {
    private storageDir: string;

    constructor(storageDir?: string) {
        this.storageDir = storageDir || path.join(os.homedir(), '.iflow', 'users');
    }

    private getUserPath(userId: string): string {
        return path.join(this.storageDir, `${userId}.json`);
    }

    private async ensureDir(): Promise<void> {
        await fs.mkdir(this.storageDir, { recursive: true });
    }

    async save(user: UserData): Promise<void> {
        await this.ensureDir();
        const userPath = this.getUserPath(user.userId);
        await fs.writeFile(userPath, JSON.stringify(user, null, 2));
    }

    async load(userId: string): Promise<UserData | null> {
        try {
            const userPath = this.getUserPath(userId);
            const content = await fs.readFile(userPath, 'utf-8');
            return JSON.parse(content);
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                return null;
            }
            throw error;
        }
    }

    async delete(userId: string): Promise<boolean> {
        try {
            const userPath = this.getUserPath(userId);
            await fs.unlink(userPath);
            return true;
        } catch (error: any) {
            if (error.code === 'ENOENT') {
                return false;
            }
            throw error;
        }
    }
}

// ============================================================================
// UserService 类
// ============================================================================

export class UserService {
    private storage: UserStorage;
    private currentUser: UserData | null = null;
    private defaultPreferences: UserPreferences = {
        language: 'en',
        theme: 'auto',
        autoSave: true,
        confirmActions: true,
        showTokenUsage: true,
        enableTelemetry: false,
    };

    constructor(storage?: UserStorage) {
        this.storage = storage || new FileUserStorage();
    }

    // ============ 用户管理 ============

    async createUser(data: Partial<UserData>): Promise<UserData> {
        const userId = data.userId || this.generateUserId();
        const now = Date.now();

        const user: UserData = {
            userId,
            email: data.email,
            name: data.name,
            avatarUrl: data.avatarUrl,
            createdAt: data.createdAt || now,
            lastLoginAt: now,
            preferences: {
                ...this.defaultPreferences,
                ...data.preferences,
            },
            tier: data.tier || UserTier.FREE,
            usage: data.usage || {
                totalRequests: 0,
                totalTokens: 0,
                monthlyRequests: 0,
                monthlyTokens: 0,
                lastResetAt: now,
            },
        };

        await this.storage.save(user);
        return user;
    }

    async getUser(userId: string): Promise<UserData | null> {
        return this.storage.load(userId);
    }

    async updateUser(userId: string, updates: Partial<UserData>): Promise<UserData | null> {
        const user = await this.getUser(userId);
        if (!user) {
            return null;
        }

        const updatedUser: UserData = {
            ...user,
            ...updates,
            preferences: {
                ...user.preferences,
                ...updates.preferences,
            },
            usage: {
                ...user.usage,
                ...updates.usage,
            },
        };

        await this.storage.save(updatedUser);
        return updatedUser;
    }

    async deleteUser(userId: string): Promise<boolean> {
        return this.storage.delete(userId);
    }

    // ============ 当前用户管理 ============

    setCurrentUser(user: UserData): void {
        this.currentUser = user;
    }

    getCurrentUser(): UserData | null {
        return this.currentUser;
    }

    async loadCurrentUser(userId: string): Promise<UserData | null> {
        const user = await this.getUser(userId);
        if (user) {
            this.currentUser = user;
        }
        return user;
    }

    clearCurrentUser(): void {
        this.currentUser = null;
    }

    // ============ 偏好管理 ============

    async updatePreferences(
        userId: string,
        preferences: Partial<UserPreferences>
    ): Promise<UserPreferences | null> {
        const user = await this.getUser(userId);
        if (!user) {
            return null;
        }

        const updatedPreferences = {
            ...user.preferences,
            ...preferences,
        };

        await this.updateUser(userId, { preferences: updatedPreferences });
        return updatedPreferences;
    }

    getPreferences(): UserPreferences {
        return this.currentUser?.preferences || { ...this.defaultPreferences };
    }

    async setPreference<K extends keyof UserPreferences>(
        key: K,
        value: UserPreferences[K]
    ): Promise<void> {
        if (this.currentUser) {
            await this.updatePreferences(this.currentUser.userId, { [key]: value });
            this.currentUser.preferences[key] = value;
        }
    }

    // ============ 使用统计 ============

    async incrementUsage(userId: string, tokens: number): Promise<void> {
        const user = await this.getUser(userId);
        if (!user) {
            return;
        }

        const now = Date.now();
        const monthStart = new Date(now).setDate(1);

        let monthlyRequests = user.usage.monthlyRequests;
        let monthlyTokens = user.usage.monthlyTokens;

        // 如果跨月了，重置月度统计
        if (user.usage.lastResetAt < monthStart) {
            monthlyRequests = 0;
            monthlyTokens = 0;
        }

        await this.updateUser(userId, {
            usage: {
                totalRequests: user.usage.totalRequests + 1,
                totalTokens: user.usage.totalTokens + tokens,
                monthlyRequests: monthlyRequests + 1,
                monthlyTokens: monthlyTokens + tokens,
                lastResetAt: now,
            },
        });
    }

    getUsage(): UsageStats | null {
        return this.currentUser?.usage || null;
    }

    // ============ 用户等级 ============

    getUserTier(): UserTier {
        return this.currentUser?.tier || UserTier.FREE;
    }

    async setUserTier(userId: string, tier: UserTier): Promise<void> {
        await this.updateUser(userId, { tier });
    }

    isPremiumUser(): boolean {
        const tier = this.getUserTier();
        return tier === UserTier.STANDARD || tier === UserTier.ENTERPRISE;
    }

    // ============ 工具方法 ============

    private generateUserId(): string {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substring(2, 8);
        return `user_${timestamp}_${random}`;
    }

    // ============ 远程用户信息获取 ============

    async fetchUserInfoFromRemote(accessToken: string): Promise<Partial<UserData>> {
        try {
            const response = await fetch(
                `https://iflow.cn/api/oauth/getUserInfo?accessToken=${accessToken}`,
                {
                    headers: {
                        'Accept': 'application/json',
                    },
                }
            );

            if (!response.ok) {
                throw new Error(`Failed to fetch user info: ${response.status}`);
            }

            const data = await response.json() as {
                userId?: string;
                id?: string;
                email?: string;
                name?: string;
                nickname?: string;
                avatarUrl?: string;
                avatar?: string;
                tier?: string;
                plan?: string;
            };

            return {
                userId: data.userId || data.id,
                email: data.email,
                name: data.name || data.nickname,
                avatarUrl: data.avatarUrl || data.avatar,
                tier: this.mapTier(data.tier || data.plan),
            };
        } catch (error) {
            console.error('Failed to fetch user info:', error);
            return {};
        }
    }

    private mapTier(tier?: string): UserTier {
        if (!tier) return UserTier.FREE;

        const tierLower = tier.toLowerCase();
        if (tierLower.includes('enterprise') || tierLower.includes('enterprise')) {
            return UserTier.ENTERPRISE;
        }
        if (tierLower.includes('standard') || tierLower.includes('pro')) {
            return UserTier.STANDARD;
        }
        return UserTier.FREE;
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalUserService: UserService | null = null;

export function getUserService(): UserService {
    if (!globalUserService) {
        globalUserService = new UserService();
    }
    return globalUserService;
}

export function resetUserService(): void {
    globalUserService = null;
}

export function createUserService(storage?: UserStorage): UserService {
    return new UserService(storage);
}
