/**
 * iFlow CLI - PermissionManager 模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 审批模式枚举
// ============================================================================

export enum ApprovalMode {
    /** 智能审批 - 自动审批低风险操作 */
    SMART = 'smart',
    /** YOLO 模式 - 自动执行所有操作，无需确认 */
    YOLO = 'yolo',
    /** 计划模式 - 只规划不执行 */
    PLAN = 'plan',
    /** 默认模式 - 需要手动确认每个操作 */
    DEFAULT = 'default',
}

// ============================================================================
// 确认决策枚举
// ============================================================================

export enum ConfirmDecision {
    /** 仅本次执行 */
    PROCEED_ONCE = 'proceed_once',
    /** 总是执行（当前会话） */
    PROCEED_ALWAYS = 'proceed_always',
    /** 总是执行（针对此服务器） */
    PROCEED_ALWAYS_SERVER = 'proceed_always_server',
    /** 总是执行（针对此工具） */
    PROCEED_ALWAYS_TOOL = 'proceed_always_tool',
    /** 使用编辑器修改 */
    MODIFY_WITH_EDITOR = 'modify_with_editor',
    /** 取消 */
    CANCEL = 'cancel',
}

// ============================================================================
// 权限类型
// ============================================================================

export enum PermissionType {
    FILE_READ = 'file_read',
    FILE_WRITE = 'file_write',
    FILE_DELETE = 'file_delete',
    SHELL_EXECUTE = 'shell_execute',
    NETWORK_ACCESS = 'network_access',
    MCP_TOOL = 'mcp_tool',
}

// ============================================================================
// 权限结果接口
// ============================================================================

export interface PermissionResult {
    allowed: boolean;
    reason?: string;
    requiresConfirmation?: boolean;
    confirmType?: 'edit' | 'mcp' | 'shell' | 'network';
    confirmData?: {
        title: string;
        message?: string;
        details?: any;
    };
}

// ============================================================================
// 安全策略配置
// ============================================================================

export interface SecurityPolicy {
    /** 是否允许执行 shell 命令 */
    allowShellCommands: boolean;
    /** 是否允许网络访问 */
    allowNetworkAccess: boolean;
    /** 是否允许文件写入 */
    allowFileWrite: boolean;
    /** 是否允许文件删除 */
    allowFileDelete: boolean;
    /** 需要确认的 shell 命令模式 */
    shellCommandConfirmPatterns: RegExp[];
    /** 禁止执行的 shell 命令模式 */
    shellCommandDenyPatterns: RegExp[];
    /** 需要确认的文件路径模式 */
    filePathConfirmPatterns: RegExp[];
    /** 禁止访问的文件路径模式 */
    filePathDenyPatterns: RegExp[];
}

// ============================================================================
// 默认安全策略
// ============================================================================

const DEFAULT_SECURITY_POLICY: SecurityPolicy = {
    allowShellCommands: true,
    allowNetworkAccess: true,
    allowFileWrite: true,
    allowFileDelete: false,
    shellCommandConfirmPatterns: [
        /^rm\s/i,
        /^sudo\s/i,
        /^chmod\s/i,
        /^chown\s/i,
        /^mv\s/i,
        /^git\s+push/i,
        /^git\s+reset\s+--hard/i,
        /^npm\s+publish/i,
        /^yarn\s+publish/i,
    ],
    shellCommandDenyPatterns: [
        /^rm\s+-rf\s+\//i, // 删除根目录
        /:\(\)\{\s*:\|:&\s*\}\s*;:/i, // Fork bomb
        />\s*\/dev\/sda/i, // 覆盖磁盘
        /^dd\s+if=.*of=\/dev/i, // dd 到设备
    ],
    filePathConfirmPatterns: [
        /\.env$/i,
        /\.pem$/i,
        /\.key$/i,
        /id_rsa/i,
        /id_ed25519/i,
        /credentials/i,
        /secrets?\.json$/i,
    ],
    filePathDenyPatterns: [
        /^\/etc\/passwd/i,
        /^\/etc\/shadow/i,
        /^\/proc\//i,
        /^\/sys\//i,
    ],
};

// ============================================================================
// PermissionManager 类
// ============================================================================

export class PermissionManager {
    private approvalMode: ApprovalMode;
    private securityPolicy: SecurityPolicy;
    private allowlist: Set<string> = new Set();
    private sessionDenylist: Set<string> = new Set();

    constructor(
        approvalMode: ApprovalMode = ApprovalMode.DEFAULT,
        securityPolicy: Partial<SecurityPolicy> = {}
    ) {
        this.approvalMode = approvalMode;
        this.securityPolicy = { ...DEFAULT_SECURITY_POLICY, ...securityPolicy };
    }

    // ============ 审批模式管理 ============

    getApprovalMode(): ApprovalMode {
        return this.approvalMode;
    }

    setApprovalMode(mode: ApprovalMode): void {
        this.approvalMode = mode;
    }

    isYoloMode(): boolean {
        return this.approvalMode === ApprovalMode.YOLO;
    }

    isSmartMode(): boolean {
        return this.approvalMode === ApprovalMode.SMART;
    }

    isPlanMode(): boolean {
        return this.approvalMode === ApprovalMode.PLAN;
    }

    // ============ 白名单管理 ============

    addToAllowlist(item: string): void {
        this.allowlist.add(item);
    }

    removeFromAllowlist(item: string): void {
        this.allowlist.delete(item);
    }

    isInAllowlist(item: string): boolean {
        return this.allowlist.has(item);
    }

    clearAllowlist(): void {
        this.allowlist.clear();
    }

    // ============ 黑名单管理 ============

    addToDenylist(item: string): void {
        this.sessionDenylist.add(item);
    }

    isInDenylist(item: string): boolean {
        return this.sessionDenylist.has(item);
    }

    // ============ Shell 命令检查 ============

    checkShellCommand(command: string): PermissionResult {
        // YOLO 模式直接允许
        if (this.isYoloMode()) {
            return { allowed: true };
        }

        // 检查黑名单
        if (this.isInDenylist(command)) {
            return {
                allowed: false,
                reason: 'Command is in session denylist',
            };
        }

        // 检查白名单
        if (this.isInAllowlist(command)) {
            return { allowed: true };
        }

        // 检查禁止模式
        for (const pattern of this.securityPolicy.shellCommandDenyPatterns) {
            if (pattern.test(command)) {
                return {
                    allowed: false,
                    reason: `Command matches denied pattern: ${pattern.source}`,
                };
            }
        }

        // 检查需要确认的模式
        for (const pattern of this.securityPolicy.shellCommandConfirmPatterns) {
            if (pattern.test(command)) {
                // SMART 模式下自动允许
                if (this.isSmartMode()) {
                    return { allowed: true };
                }

                return {
                    allowed: false,
                    requiresConfirmation: true,
                    confirmType: 'shell',
                    confirmData: {
                        title: 'Confirm Shell Command',
                        message: `The following command requires confirmation: ${command}`,
                    },
                };
            }
        }

        // SMART 模式自动允许其他命令
        if (this.isSmartMode()) {
            return { allowed: true };
        }

        // 默认需要确认
        return {
            allowed: false,
            requiresConfirmation: true,
            confirmType: 'shell',
            confirmData: {
                title: 'Confirm Shell Command',
                message: command,
            },
        };
    }

    // ============ 文件操作检查 ============

    checkFileAccess(
        filePath: string,
        operation: 'read' | 'write' | 'delete'
    ): PermissionResult {
        // YOLO 模式直接允许
        if (this.isYoloMode()) {
            return { allowed: true };
        }

        // 检查禁止访问的路径
        for (const pattern of this.securityPolicy.filePathDenyPatterns) {
            if (pattern.test(filePath)) {
                return {
                    allowed: false,
                    reason: `Access to this path is denied: ${filePath}`,
                };
            }
        }

        // 删除操作特殊检查
        if (operation === 'delete' && !this.securityPolicy.allowFileDelete) {
            return {
                allowed: false,
                reason: 'File deletion is not allowed by security policy',
            };
        }

        // 写入操作检查
        if (operation === 'write' && !this.securityPolicy.allowFileWrite) {
            return {
                allowed: false,
                reason: 'File write is not allowed by security policy',
            };
        }

        // 检查敏感文件
        for (const pattern of this.securityPolicy.filePathConfirmPatterns) {
            if (pattern.test(filePath)) {
                // SMART 模式自动允许
                if (this.isSmartMode()) {
                    return { allowed: true };
                }

                return {
                    allowed: false,
                    requiresConfirmation: true,
                    confirmType: 'edit',
                    confirmData: {
                        title: `Confirm ${operation.toUpperCase()} Operation`,
                        message: `Accessing sensitive file: ${filePath}`,
                    },
                };
            }
        }

        // SMART 模式自动允许
        if (this.isSmartMode()) {
            return { allowed: true };
        }

        // 默认需要确认
        return {
            allowed: false,
            requiresConfirmation: true,
            confirmType: 'edit',
            confirmData: {
                title: `Confirm ${operation.toUpperCase()} Operation`,
                message: filePath,
            },
        };
    }

    // ============ 网络访问检查 ============

    checkNetworkAccess(url: string): PermissionResult {
        // YOLO 模式直接允许
        if (this.isYoloMode()) {
            return { allowed: true };
        }

        if (!this.securityPolicy.allowNetworkAccess) {
            return {
                allowed: false,
                reason: 'Network access is not allowed by security policy',
            };
        }

        // SMART 模式自动允许
        if (this.isSmartMode()) {
            return { allowed: true };
        }

        // 默认需要确认
        return {
            allowed: false,
            requiresConfirmation: true,
            confirmType: 'network',
            confirmData: {
                title: 'Confirm Network Access',
                message: url,
            },
        };
    }

    // ============ MCP 工具检查 ============

    checkMcpTool(serverName: string, toolName: string): PermissionResult {
        // YOLO 模式直接允许
        if (this.isYoloMode()) {
            return { allowed: true };
        }

        const fullToolName = `${serverName}__${toolName}`;

        // 检查白名单
        if (this.isInAllowlist(fullToolName) || this.isInAllowlist(serverName)) {
            return { allowed: true };
        }

        // SMART 模式自动允许
        if (this.isSmartMode()) {
            return { allowed: true };
        }

        // 默认需要确认
        return {
            allowed: false,
            requiresConfirmation: true,
            confirmType: 'mcp',
            confirmData: {
                title: 'Confirm MCP Tool Execution',
                message: `Server: ${serverName}, Tool: ${toolName}`,
            },
        };
    }

    // ============ 工具权限检查 ============

    checkToolPermission(toolName: string, params: any): PermissionResult {
        switch (toolName) {
            case 'run_shell_command':
                return this.checkShellCommand(params.command || '');

            case 'read_file':
            case 'read_many_files':
                return this.checkFileAccess(params.absolute_path || params.path || '', 'read');

            case 'write_file':
            case 'replace':
            case 'multi_edit':
                return this.checkFileAccess(params.file_path || '', 'write');

            case 'web_fetch':
            case 'web_search':
                return this.checkNetworkAccess(params.url || params.query || '');

            default:
                // 其他工具默认允许
                return { allowed: true };
        }
    }

    // ============ 安全策略更新 ============

    updateSecurityPolicy(policy: Partial<SecurityPolicy>): void {
        this.securityPolicy = { ...this.securityPolicy, ...policy };
    }

    getSecurityPolicy(): SecurityPolicy {
        return { ...this.securityPolicy };
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalPermissionManager: PermissionManager | null = null;

export function getPermissionManager(): PermissionManager {
    if (!globalPermissionManager) {
        globalPermissionManager = new PermissionManager();
    }
    return globalPermissionManager;
}

export function resetPermissionManager(): void {
    globalPermissionManager = null;
}

export function createPermissionManager(
    approvalMode?: ApprovalMode,
    securityPolicy?: Partial<SecurityPolicy>
): PermissionManager {
    return new PermissionManager(approvalMode, securityPolicy);
}
