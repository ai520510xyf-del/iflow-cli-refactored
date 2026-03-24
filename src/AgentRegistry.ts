/**
 * iFlow CLI - AgentRegistry 模块
 * 从 bundle 重构的可运行版本
 */

import path from 'path';
import { promises as fs } from 'fs';
import { platform, release, type as osType } from 'os';

// ============ 类型定义 ============

export interface AgentConfig {
    agentType: string;
    name?: string;
    description?: string;
    whenToUse?: string;
    allowedTools: string[];
    allowedMcps?: string[];
    systemPrompt?: string;
    proactive?: boolean;
    model?: string;
    isInheritTools?: boolean;
    isInheritMcps?: boolean;
    color?: string;
    isBuiltIn?: boolean;
    sourcePath?: string;
}

export interface DirectoryInfo {
    global: string;
    project: string;
}

export interface OsInfo {
    platform: string;
    release: string;
    type: string;
}

// ============ 常量 ============

export const AGENT_COLORS = ['blue', 'green', 'yellow', 'purple', 'orange', 'brown', 'red'] as const;
export const AGENT_COLOR_EMOJI = new Map([
    ['blue', '🔵'],
    ['green', '🟢'],
    ['yellow', '🟡'],
    ['purple', '🟣'],
    ['orange', '🟠'],
    ['brown', '🟤'],
    ['red', '🔴']
]);

// 默认工具列表
const DEFAULT_TOOLS = [
    'read_file', 'glob', 'save_memory', 'todo_read', 'todo_write',
    'exit_plan_mode', 'list_directory', 'search_file_content',
    'run_shell_command', 'web_search', 'web_fetch', 'task'
];

// ============ AgentRegistry 类 ============

export class AgentRegistry {
    private agents: Map<string, AgentConfig> = new Map();
    private builtInAgents: AgentConfig[] = [];
    private scanner: DirectoryScanner;
    private osInfo: OsInfo;
    public osVersion: string;

    constructor(projectRoot: string) {
        this.osInfo = {
            platform: platform(),
            release: release(),
            type: osType()
        };
        this.osVersion = `${this.osInfo.type} ${this.osInfo.release}`;
        this.scanner = new DirectoryScanner(projectRoot);
        this.initializeBuiltInAgents();
    }

    private initializeBuiltInAgents(): void {
        this.builtInAgents = [
            {
                agentType: 'general-purpose',
                name: 'General Purpose Agent',
                description: 'General-purpose agent for researching complex questions, searching for code, and executing multi-step tasks.',
                whenToUse: 'For complex research, code searching, and multi-step tasks',
                allowedTools: ['*'],
                systemPrompt: 'You are an agent for iFlow CLI. Given the user message, you should use the tools available to complete the task.',
                isBuiltIn: true
            },
            {
                agentType: 'plan-agent',
                name: 'Plan Agent',
                description: 'Specialized agent for planning and analysis without making any file modifications.',
                whenToUse: 'Based on sufficient context, for planning, analysis, and outlining implementation steps without making changes',
                allowedTools: DEFAULT_TOOLS.filter(t => t !== 'task'),
                systemPrompt: 'You are a software architect and planning specialist for iFlow CLI.',
                isBuiltIn: true
            },
            {
                agentType: 'explore-agent',
                name: 'Explore Agent',
                description: 'Specialized agent for exploring and analyzing codebases/projects.',
                whenToUse: 'For exploring, understanding and analyzing codebases/project/files without making changes',
                allowedTools: DEFAULT_TOOLS,
                systemPrompt: 'You are an exploration specialist for iFlow CLI.',
                isBuiltIn: true
            }
        ];

        this.builtInAgents.forEach(agent => this.register(agent));
    }

    // ============ 核心方法 ============

    register(agent: AgentConfig): void {
        this.agents.set(agent.agentType, agent);
    }

    unregister(agentType: string): boolean {
        return this.agents.delete(agentType);
    }

    getAllAgents(): AgentConfig[] {
        return Array.from(this.agents.values());
    }

    get(agentType: string): AgentConfig | undefined {
        let agent = this.agents.get(agentType);
        if (agent) return agent;

        // 支持连字符/下划线变体查找
        const normalizedType = agentType.replace(/[-_]/g, '-');
        const underscoreType = agentType.replace(/[-_]/g, '_');

        for (const [key, value] of this.agents.entries()) {
            const normalizedKey = key.replace(/[-_]/g, '-');
            const underscoreKey = key.replace(/[-_]/g, '_');
            if (normalizedKey === normalizedType || 
                underscoreKey === underscoreType ||
                key === underscoreType ||
                key === normalizedType) {
                return value;
            }
        }
        return undefined;
    }

    getAll(): AgentConfig[] {
        return Array.from(this.agents.values());
    }

    getBuiltIn(): AgentConfig[] {
        return this.builtInAgents;
    }

    getCustom(): AgentConfig[] {
        return Array.from(this.agents.values()).filter(a => !a.isBuiltIn);
    }

    has(agentType: string): boolean {
        return this.get(agentType) !== undefined;
    }

    clearCustom(): void {
        this.getCustom().forEach(agent => this.agents.delete(agent.agentType));
    }

    reload(): void {
        this.agents.clear();
        this.builtInAgents.forEach(agent => this.register(agent));
    }

    // ============ 工具权限解析 ============

    resolveToolPermissions(agentType: string, tools: any[]): any[] {
        const agent = this.get(agentType);
        if (!agent) return tools;

        const mcpTools: any[] = [];
        const regularTools: any[] = [];

        tools.forEach(tool => {
            if (this.isMcpTool(tool)) {
                mcpTools.push(tool);
            } else {
                regularTools.push(tool);
            }
        });

        let allowedRegular: any[];
        const inheritTools = agent.isInheritTools ?? true;

        if ((agent.allowedTools.length === 0 && inheritTools) || 
            agent.allowedTools.includes('*')) {
            allowedRegular = regularTools;
        } else if (agent.allowedTools.length === 0 && !inheritTools) {
            allowedRegular = [];
        } else {
            const allowedSet = new Set<string>();
            for (const allowedTool of agent.allowedTools) {
                for (const tool of regularTools) {
                    if (tool.name.toLowerCase() === allowedTool.toLowerCase()) {
                        allowedSet.add(tool.name.toLowerCase());
                    } else if (tool.aliases) {
                        for (const alias of tool.aliases) {
                            if (alias.toLowerCase() === allowedTool.toLowerCase()) {
                                allowedSet.add(tool.name.toLowerCase());
                            }
                        }
                    }
                }
            }
            allowedRegular = regularTools.filter(t => {
                const name = t.name.toLowerCase();
                return name !== 'task' && allowedSet.has(name);
            });
        }

        const inheritMcps = agent.isInheritMcps ?? true;
        let allowedMcp: any[];

        if (agent.allowedMcps && agent.allowedMcps.length > 0) {
            allowedMcp = this.filterMcpTools(mcpTools, agent.allowedMcps);
        } else if (inheritMcps) {
            allowedMcp = mcpTools;
        } else {
            allowedMcp = [];
        }

        return [...allowedRegular, ...allowedMcp];
    }

    private isMcpTool(tool: any): boolean {
        return tool.name?.includes('mcp__') || tool.isMcp === true;
    }

    private filterMcpTools(tools: any[], allowedMcps: string[]): any[] {
        return tools.filter(tool => {
            const mcpName = tool.name?.split('__')[1];
            return mcpName && allowedMcps.includes(mcpName);
        });
    }

    // ============ Agent 创建 ============

    async createAgent(config: AgentConfig & { location?: string }): Promise<string> {
        const color = this.getRandomColor();
        const { global, project } = this.scanner.getDirectoryPaths();
        const targetDir = config.location === 'global' ? global : project;

        await this.ensureDirectory(targetDir);

        const filename = `${config.agentType}.md`;
        const filePath = path.join(targetDir, filename);

        if (await this.fileExists(filePath)) {
            throw new Error(`Agent file already exists: ${filePath}`);
        }

        const content = this.generateAgentFile({ ...config, color });
        await fs.writeFile(filePath, content, 'utf-8');

        return filePath;
    }

    generateAgentFile(config: AgentConfig): string {
        const lines = [
            '---',
            `agent-type: ${config.agentType}`,
            config.name ? `name: ${config.name}` : '',
            config.description ? `description: ${config.description}` : '',
            `when-to-use: ${config.whenToUse || ''}`,
            `allowed-tools: ${this.formatToolsList(config.allowedTools)}`,
            config.allowedMcps && config.allowedMcps.length > 0 
                ? `allowed-mcps: ${this.formatMcpsList(config.allowedMcps)}` : '',
            config.proactive ? `proactive: ${config.proactive}` : '',
            config.model ? `model: ${config.model}` : '',
            config.isInheritTools !== undefined ? `inherit-tools: ${config.isInheritTools}` : '',
            config.isInheritMcps !== undefined ? `inherit-mcps: ${config.isInheritMcps}` : '',
            `color: ${config.color}`,
            '---'
        ].filter(line => line.length > 0);

        return `${lines.join('\n')}\n\n${config.systemPrompt || ''}\n`;
    }

    private formatToolsList(tools: string[]): string {
        return tools.length === 1 && tools[0] === '*' ? '*' : tools.join(', ');
    }

    private formatMcpsList(mcps: string[]): string {
        return mcps.join(', ');
    }

    // ============ 辅助方法 ============

    getRandomColor(): string {
        const index = Math.floor(Math.random() * AGENT_COLORS.length);
        return AGENT_COLORS[index];
    }

    getAgentColors(count: number): string[] {
        if (count < 0) throw new Error('Count must be non-negative');
        if (count === 0) return [];
        
        if (count <= AGENT_COLORS.length) {
            return [...AGENT_COLORS].sort(() => Math.random() - 0.5).slice(0, count);
        }

        const colors: string[] = [];
        for (let i = 0; i < count; i++) {
            const index = Math.floor(Math.random() * AGENT_COLORS.length);
            colors.push(AGENT_COLORS[index]);
        }
        return colors;
    }

    private async fileExists(filePath: string): Promise<boolean> {
        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }

    private async ensureDirectory(dirPath: string): Promise<void> {
        try {
            await fs.mkdir(dirPath, { recursive: true });
        } catch (error) {
            throw new Error(`Failed to create directory ${dirPath}: ${error}`);
        }
    }

    getDirectoryPaths(): DirectoryInfo {
        return this.scanner.getDirectoryPaths();
    }

    async listAgents(scope: 'global' | 'project' = 'project'): Promise<string[]> {
        const { global, project } = this.scanner.getDirectoryPaths();
        const targetDir = scope === 'global' ? global : project;

        try {
            const entries = await fs.readdir(targetDir, { withFileTypes: true });
            const agents: string[] = [];

            for (const entry of entries) {
                if (entry.isFile() && entry.name.endsWith('.md')) {
                    agents.push(entry.name.replace('.md', ''));
                }
            }

            return agents;
        } catch (error: any) {
            if (error?.code === 'ENOENT') return [];
            throw error;
        }
    }
}

// ============ 辅助类 ============

class DirectoryScanner {
    private projectRoot: string;
    private globalDir: string;
    private projectDir: string;

    constructor(projectRoot: string) {
        this.projectRoot = projectRoot;
        this.globalDir = path.join(process.env.HOME || '', '.iflow', 'agents');
        this.projectDir = path.join(projectRoot, '.iflow', 'agents');
    }

    getDirectoryPaths(): DirectoryInfo {
        return {
            global: this.globalDir,
            project: this.projectDir
        };
    }
}

// ============ 默认实例 ============

let defaultInstance: AgentRegistry | null = null;

export function getAgentRegistry(projectRoot?: string): AgentRegistry {
    if (!defaultInstance) {
        defaultInstance = new AgentRegistry(projectRoot || process.cwd());
    }
    return defaultInstance;
}

export default AgentRegistry;
