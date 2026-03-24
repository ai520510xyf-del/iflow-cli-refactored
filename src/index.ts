/**
 * iFlow CLI - 主入口文件
 * 从 bundle 重构的完整版本
 */

// ============================================================================
// 核心管理器
// ============================================================================

export { AgentRegistry, getAgentRegistry } from './AgentRegistry';
export { PluginManager } from './PluginManager';
export { TaskStatistics, TaskStats } from './TaskStatistics';
export { ToolRegistry, MCPClientManager, ToolConfig } from './ToolRegistry';

// ToolRegistry 工厂函数 - 需要 ToolConfig 实现
import { ToolRegistry, ToolConfig } from './ToolRegistry';
let toolRegistryInstance: ToolRegistry | null = null;
export function getToolRegistry(config?: ToolConfig): ToolRegistry | null {
  if (!toolRegistryInstance && config) {
    toolRegistryInstance = new ToolRegistry(config);
  }
  return toolRegistryInstance;
}
export { SkillRegistry, getSkillRegistry } from './SkillRegistry';
export { HookManager } from './HookManager';
export { ConfigManager, getConfigManager } from './ConfigManager';
export { SessionManager, getSessionManager, SessionStats } from './SessionManager';
export { PermissionManager, getPermissionManager, createPermissionManager, ApprovalMode, ConfirmDecision } from './PermissionManager';
export { ConversationManager, getConversationManager, createConversationManager, FileSessionStorage } from './ConversationManager';

// ============================================================================
// 服务
// ============================================================================

export { AuthService, getAuthService, createAuthService, AuthType } from './AuthService';
export { UserService, getUserService, createUserService, FileUserStorage, UserTier } from './UserService';
export { ModelProvider, getModelProvider, createModelProvider, DEFAULT_MODEL_CAPABILITIES } from './ModelProvider';
export { TelemetryService, getTelemetryService, createTelemetryService } from './TelemetryService';
export { ContextManager, getContextManager, createContextManager } from './ContextManager';
export { ResourceMonitor, getResourceMonitor, createResourceMonitor } from './ResourceMonitor';

// ============================================================================
// 工具模块
// ============================================================================

export { getI18n, createI18n, t } from './I18n';
export type { Language, TranslationMessages } from './I18n';
export { Logger, getLogger, createLogger, logger, LogLevel } from './Logger';
export type { LoggerConfig } from './Logger';
export { DiffEngine, getDiffEngine, createDiffEngine } from './DiffEngine';
export type { DiffLine, DiffHunk, FileDiff } from './DiffEngine';

// ============================================================================
// 工具
// ============================================================================

export * from './tools';

// ============================================================================
// 类型重导出 (仅导出未在上面导出的类型)
// ============================================================================

export type { AgentConfig } from './AgentRegistry';
export type { BaseTool, ToolSchema, ToolResult, ToolParameter } from './tools';
export type { Skill } from './SkillRegistry';
export type { SessionOptions } from './SessionManager';
export type { PermissionResult, SecurityPolicy } from './PermissionManager';
export type { Message, ConversationState, SessionStorage } from './ConversationManager';
export type { AuthConfig, AuthState, TokenInfo, UserInfo as AuthUserInfo } from './AuthService';
export type { UserData, UserPreferences, UsageStats } from './UserService';
export type { ModelCapability, ModelConfig } from './ModelProvider';
export type { TelemetryEvent, TelemetryConfig } from './TelemetryService';
export type { ContextMessage, ContextStats, ContextLimits, ContextFile } from './ContextManager';
export type { ResourceUsage, ResourceLimits } from './ResourceMonitor';

// ============================================================================
// 版本信息
// ============================================================================

export const VERSION = '1.0.0';
export const BUILD_DATE = new Date().toISOString().split('T')[0];

// ============================================================================
// 初始化函数
// ============================================================================

import { ApprovalMode } from './PermissionManager';
import { getAuthService } from './AuthService';
import { getTelemetryService } from './TelemetryService';

export interface InitializeOptions {
    configDir?: string;
    workspaceDir?: string;
    approvalMode?: ApprovalMode;
    model?: string;
    debug?: boolean;
}

export async function initialize(options: InitializeOptions = {}): Promise<void> {
    // ConfigManager 使用 workspaceDir 作为 targetDir
    const workspaceDir = options.workspaceDir || process.cwd();
    // getConfigManager 会创建一个新的 ConfigManager 实例

    // 初始化服务
    const authService = getAuthService();
    await authService.loadAuthConfig();

    // 启动遥测
    const telemetryService = getTelemetryService();
    telemetryService.trackSessionStart();

    console.log(`iFlow CLI initialized (v${VERSION})`);
}
