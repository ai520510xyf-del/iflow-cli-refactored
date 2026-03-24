/**
 * iFlow CLI - PluginManager 模块
 * 从 bundle 重构的可运行版本
 */

import { promises as fs } from 'fs';
import path from 'path';

// ============ 类型定义 ============

export interface PluginConfig {
    name: string;
    version?: string;
    commands?: string | string[];
    skills?: string | string[];
    agents?: string | string[];
    hooks?: string;
    mcpServers?: string | Record<string, McpServerConfig>;
    lspServers?: string | Record<string, LspServerConfig>;
}

export interface PluginMetadata {
    pluginDir: string;
    manifestPath: string;
    format: string;
}

export interface LoadedPlugin {
    config: PluginConfig;
    metadata: PluginMetadata;
    pluginDir: string;
    enabled: boolean;
    scope: 'user' | 'project' | 'global';
}

export interface McpServerConfig {
    command: string;
    args?: string[];
    env?: Record<string, string>;
    cwd?: string;
}

export interface LspServerConfig {
    command: string;
    args?: string[];
    env?: Record<string, string>;
}

export interface ComponentPaths {
    commands: string[];
    skills: string[];
    agents: string[];
    hooks: string | null;
    mcpServers: string | null;
    lspServers: string | null;
}

// ============ 简化的注册表接口 ============

interface SkillRegistry {
    register(skill: any): void;
    unregister(name: string): void;
    getAll(): any[];
}

interface AgentRegistry {
    register(agent: any): void;
    unregister(agentType: string): void;
    getAllAgents(): any[];
}

// ============ PluginLoader 类 ============

class PluginLoader {
    private cache: Map<string, any> = new Map();

    async initialize(): Promise<void> {
        // 初始化缓存
    }

    async loadPlugin(
        pluginDir: string,
        overrides: Partial<PluginConfig> = {},
        options: any = {},
        scope: 'user' | 'project' | 'global' = 'user'
    ): Promise<LoadedPlugin> {
        const manifestPath = path.join(pluginDir, 'plugin.json');
        const config = await this.readPluginConfig(manifestPath);
        this.validateConfig(config);

        return {
            config: { ...config, ...overrides },
            metadata: {
                pluginDir,
                manifestPath,
                format: 'json'
            },
            pluginDir,
            enabled: true,
            scope
        };
    }

    async readPluginConfig(manifestPath: string): Promise<PluginConfig> {
        try {
            const content = await fs.readFile(manifestPath, 'utf-8');
            return JSON.parse(content);
        } catch (error) {
            throw new Error(`Failed to read plugin configuration from ${manifestPath}: ${error}`);
        }
    }

    validateConfig(config: PluginConfig): void {
        if (!config.name) {
            throw new Error('Plugin name is required');
        }
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(config.name)) {
            throw new Error(`Plugin name must be in kebab-case format: ${config.name}`);
        }
        if (config.version && !/^\d+\.\d+\.\d+/.test(config.version)) {
            console.warn(`Plugin version should follow semantic versioning: ${config.version}`);
        }
    }

    async scanPlugins(directory: string): Promise<string[]> {
        try {
            const entries = await fs.readdir(directory, { withFileTypes: true });
            const plugins: string[] = [];

            for (const entry of entries) {
                let isDir = entry.isDirectory();
                if (!isDir && entry.isSymbolicLink()) {
                    try {
                        const fullPath = path.join(directory, entry.name);
                        isDir = (await fs.stat(fullPath)).isDirectory();
                    } catch {
                        continue;
                    }
                }
                if (isDir) {
                    const pluginPath = path.join(directory, entry.name);
                    if (await this.isValidPlugin(pluginPath)) {
                        plugins.push(pluginPath);
                    }
                }
            }

            return plugins;
        } catch {
            return [];
        }
    }

    private async isValidPlugin(pluginDir: string): Promise<boolean> {
        try {
            const manifestPath = path.join(pluginDir, 'plugin.json');
            await fs.access(manifestPath);
            return true;
        } catch {
            return false;
        }
    }

    async resolveComponentPaths(config: PluginConfig, pluginDir: string): Promise<ComponentPaths> {
        const paths: ComponentPaths = {
            commands: [],
            skills: [],
            agents: [],
            hooks: null,
            mcpServers: null,
            lspServers: null
        };

        // 解析 commands
        if (config.commands) {
            paths.commands = await this.resolvePathArray(config.commands, pluginDir);
        } else {
            const defaultPath = path.join(pluginDir, 'commands');
            if (await this.pathExists(defaultPath)) {
                paths.commands = [defaultPath];
            }
        }

        // 解析 skills
        if (config.skills) {
            paths.skills = await this.resolvePathArray(config.skills, pluginDir);
        } else {
            const defaultPath = path.join(pluginDir, 'skills');
            if (await this.pathExists(defaultPath)) {
                paths.skills = [defaultPath];
            }
        }

        // 解析 agents
        if (config.agents) {
            paths.agents = await this.resolvePathArray(config.agents, pluginDir);
        } else {
            const defaultPath = path.join(pluginDir, 'agents');
            if (await this.pathExists(defaultPath)) {
                paths.agents = [defaultPath];
            }
        }

        // 解析 hooks
        if (typeof config.hooks === 'string') {
            paths.hooks = path.resolve(pluginDir, config.hooks);
        } else {
            const defaultPath = path.join(pluginDir, 'hooks', 'hooks.json');
            if (await this.pathExists(defaultPath)) {
                paths.hooks = defaultPath;
            }
        }

        // 解析 mcpServers
        if (typeof config.mcpServers === 'string') {
            paths.mcpServers = path.resolve(pluginDir, config.mcpServers);
        } else {
            const defaultPath = path.join(pluginDir, '.mcp.json');
            if (await this.pathExists(defaultPath)) {
                paths.mcpServers = defaultPath;
            }
        }

        // 解析 lspServers
        if (typeof config.lspServers === 'string') {
            paths.lspServers = path.resolve(pluginDir, config.lspServers);
        } else {
            const defaultPath = path.join(pluginDir, '.lsp.json');
            if (await this.pathExists(defaultPath)) {
                paths.lspServers = defaultPath;
            }
        }

        return paths;
    }

    private async resolvePathArray(input: string | string[], baseDir: string): Promise<string[]> {
        const items = Array.isArray(input) ? input : [input];
        const paths: string[] = [];

        for (const item of items) {
            const resolved = path.resolve(baseDir, item);
            if (await this.pathExists(resolved)) {
                paths.push(resolved);
            }
        }

        return paths;
    }

    private async pathExists(filePath: string): Promise<boolean> {
        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }
}

// ============ PluginManager 类 ============

export class PluginManager {
    private pluginLoader: PluginLoader;
    private toolRegistry: any;
    private skillRegistry: SkillRegistry | null;
    private agentRegistry: AgentRegistry | null;
    private lspManager: any;
    private hookManager: any;

    private pluginMcpServers: Map<string, Set<string>> = new Map();
    private pluginMcpConfigs: Map<string, McpServerConfig> = new Map();
    private pluginLspServers: Map<string, Set<string>> = new Map();

    constructor(
        toolRegistry?: any,
        skillRegistry?: SkillRegistry,
        agentRegistry?: AgentRegistry,
        lspManager?: any,
        hookManager?: any
    ) {
        this.pluginLoader = new PluginLoader();
        this.toolRegistry = toolRegistry;
        this.skillRegistry = skillRegistry || null;
        this.agentRegistry = agentRegistry || null;
        this.lspManager = lspManager || null;
        this.hookManager = hookManager || null;
    }

    async registerPlugin(plugin: LoadedPlugin): Promise<void> {
        if (!plugin.enabled) return;

        const paths = await this.pluginLoader.resolveComponentPaths(plugin.config, plugin.pluginDir);

        await this.registerMcpServers(plugin, paths.mcpServers);
        await this.registerSkills(plugin, paths.skills);
        await this.registerAgents(plugin, paths.agents);
        await this.registerLspServers(plugin, paths.lspServers);
        await this.registerHooks(plugin, paths.hooks);
    }

    async unregisterPlugin(plugin: LoadedPlugin): Promise<void> {
        await this.unregisterMcpServers(plugin);
        await this.unregisterSkills(plugin);
        await this.unregisterAgents(plugin);
        await this.unregisterLspServers(plugin);
        await this.unregisterHooks(plugin);
    }

    // ============ MCP Servers ============

    private async registerMcpServers(plugin: LoadedPlugin, configPath: string | null): Promise<void> {
        if (!configPath && typeof plugin.config.mcpServers !== 'object') return;

        try {
            let mcpConfig: any;

            if (typeof plugin.config.mcpServers === 'object') {
                mcpConfig = plugin.config.mcpServers;
            } else if (configPath) {
                const content = await fs.readFile(configPath, 'utf-8');
                mcpConfig = JSON.parse(content);
            } else {
                return;
            }

            if (!mcpConfig.mcpServers) return;

            for (const [name, config] of Object.entries(mcpConfig.mcpServers)) {
                if (!this.pluginMcpServers.has(plugin.config.name)) {
                    this.pluginMcpServers.set(plugin.config.name, new Set());
                }
                this.pluginMcpServers.get(plugin.config.name)!.add(name);
                this.pluginMcpConfigs.set(name, config as McpServerConfig);
            }
        } catch (error) {
            console.error(`Failed to register MCP servers from plugin ${plugin.config.name}:`, error);
        }
    }

    private async unregisterMcpServers(plugin: LoadedPlugin): Promise<void> {
        const servers = this.pluginMcpServers.get(plugin.config.name);
        if (!servers || servers.size === 0) return;

        for (const server of servers) {
            this.pluginMcpConfigs.delete(server);
        }
        this.pluginMcpServers.delete(plugin.config.name);
    }

    // ============ Skills ============

    private async registerSkills(plugin: LoadedPlugin, skillPaths: string[]): Promise<void> {
        if (skillPaths.length === 0 || !this.skillRegistry) return;

        for (const skillPath of skillPaths) {
            try {
                const entries = await fs.readdir(skillPath, { withFileTypes: true });

                for (const entry of entries) {
                    if (!entry.isDirectory()) continue;

                    const skillDir = path.join(skillPath, entry.name);
                    const skillFile = path.join(skillDir, 'SKILL.md');

                    try {
                        await fs.access(skillFile);
                        const content = await fs.readFile(skillFile, 'utf-8');

                        const skill = {
                            name: entry.name,
                            description: `Skill from plugin ${plugin.config.name}`,
                            content,
                            location: 'project',
                            filePath: skillFile,
                            baseDirectory: skillDir,
                            sourcePath: skillDir,
                            pluginName: plugin.config.name
                        };

                        this.skillRegistry!.register(skill);
                    } catch {}
                }
            } catch (error) {
                console.error(`Failed to register skills from ${skillPath}:`, error);
            }
        }
    }

    private async unregisterSkills(plugin: LoadedPlugin): Promise<void> {
        if (!this.skillRegistry) return;

        const skills = this.skillRegistry.getAll();
        for (const skill of skills) {
            if (skill.pluginName === plugin.config.name) {
                this.skillRegistry.unregister(skill.name);
            }
        }
    }

    // ============ Agents ============

    private async registerAgents(plugin: LoadedPlugin, agentPaths: string[]): Promise<void> {
        if (agentPaths.length === 0 || !this.agentRegistry) return;

        for (const agentPath of agentPaths) {
            try {
                const entries = await fs.readdir(agentPath, { withFileTypes: true });

                for (const entry of entries) {
                    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;

                    const agentFile = path.join(agentPath, entry.name);

                    try {
                        const content = await fs.readFile(agentFile, 'utf-8');
                        const agent = this.parseAgentMarkdown(
                            content,
                            path.basename(entry.name, '.md'),
                            agentFile,
                            plugin.config.name
                        );

                        this.agentRegistry!.register(agent);
                    } catch (error) {
                        console.error(`Failed to parse agent ${entry.name}:`, error);
                    }
                }
            } catch (error) {
                console.error(`Failed to register agents from ${agentPath}:`, error);
            }
        }
    }

    private async unregisterAgents(plugin: LoadedPlugin): Promise<void> {
        if (!this.agentRegistry) return;

        const agents = this.agentRegistry.getAllAgents();
        for (const agent of agents) {
            if (agent.sourcePath?.includes(plugin.pluginDir)) {
                this.agentRegistry.unregister(agent.agentType);
            }
        }
    }

    // ============ Agent Markdown Parser ============

    parseAgentMarkdown(content: string, agentType: string, filePath: string, pluginName: string): any {
        const result: any = {
            agentType,
            sourcePath: filePath,
            isBuiltIn: false
        };

        const lines = content.split('\n');
        let inFrontmatter = false;
        let systemPrompt = '';

        for (const line of lines) {
            if (line.trim() === '---') {
                inFrontmatter = !inFrontmatter;
                continue;
            }

            if (inFrontmatter) {
                const match = line.match(/^(\w+):\s*(.+)$/);
                if (match) {
                    const [, key, value] = match;
                    switch (key) {
                        case 'name':
                            result.name = value;
                            break;
                        case 'description':
                            result.description = value;
                            break;
                        case 'whenToUse':
                            result.whenToUse = value;
                            break;
                        case 'allowedTools':
                            result.allowedTools = value.split(',').map((s: string) => s.trim());
                            break;
                        case 'allowedMcps':
                            result.allowedMcps = value.split(',').map((s: string) => s.trim());
                            break;
                        case 'proactive':
                            result.proactive = value.toLowerCase() === 'true';
                            break;
                    }
                }
            } else {
                systemPrompt += line + '\n';
            }
        }

        return {
            agentType: result.agentType,
            name: result.name || agentType,
            description: result.description || '',
            whenToUse: result.whenToUse || '',
            allowedTools: result.allowedTools || ['*'],
            allowedMcps: result.allowedMcps,
            systemPrompt: systemPrompt.trim(),
            isBuiltIn: false,
            proactive: result.proactive || false,
            sourcePath: filePath
        };
    }

    // ============ LSP Servers ============

    private async registerLspServers(plugin: LoadedPlugin, configPath: string | null): Promise<void> {
        // LSP 注册逻辑
    }

    private async unregisterLspServers(plugin: LoadedPlugin): Promise<void> {
        // LSP 注销逻辑
    }

    // ============ Hooks ============

    private async registerHooks(plugin: LoadedPlugin, hooksPath: string | null): Promise<void> {
        // Hooks 注册逻辑
    }

    private async unregisterHooks(plugin: LoadedPlugin): Promise<void> {
        // Hooks 注销逻辑
    }

    // ============ 工具方法 ============

    getMcpConfigs(): Map<string, McpServerConfig> {
        return this.pluginMcpConfigs;
    }

    getPluginLoader(): PluginLoader {
        return this.pluginLoader;
    }
}

export default PluginManager;
