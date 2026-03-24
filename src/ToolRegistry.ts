/**
 * iFlow CLI - ToolRegistry Module
 * Refactored from decompiled bundle
 * 
 * Core functionality: Tool registration, discovery, and management
 */

import { spawn } from 'node:child_process';
import { StringDecoder } from 'node:string_decoder';

// ============================================================================
// Types and Interfaces
// ============================================================================

export enum AuthType {
  OPENAI_COMPATIBLE = 'openai_compatible',
  IFLOW_SERVICE = 'iflow_service',
  AONE_SERVICE = 'aone_service',
}

export enum DiscoveryState {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
}

export enum ToolCategory {
  FILE_SYSTEM = 'file_system',
  NETWORK = 'network',
  CODE_ANALYSIS = 'code_analysis',
  SYSTEM = 'system',
  OTHER = 'other',
}

export enum ToolPriority {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export interface ToolSchema {
  name: string;
  description: string;
  parameters?: any;
  parametersJsonSchema?: any;
}

export interface ToolExecuteResult {
  llmContent: string;
  returnDisplay: string;
  error?: {
    message: string;
    type: string;
  };
}

export interface ToolConfirmResult {
  type: string;
  title: string;
  serverName?: string;
  toolName?: string;
  toolDisplayName?: string;
  onConfirm?: (action: any) => Promise<void>;
}

export interface McpServerConfig {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  disabled?: boolean;
  description?: string;
  initMode?: 'on-demand' | 'always';
}

export interface ToolConfig {
  getMcpServers(): Record<string, McpServerConfig> | undefined;
  getMcpServerCommand(): string | undefined;
  getToolDiscoveryCommand(): string | undefined;
  getToolCallCommand(): string | undefined;
  getDebugMode(): boolean;
  getWorkspaceContext(): any;
  getPromptRegistry(): any;
  getAuthType(): AuthType;
  isIFlowService(): boolean;
  isAoneService(): boolean;
  getSearchApiKey(): string | undefined;
}

// ============================================================================
// Base Tool Class
// ============================================================================

export abstract class BaseTool {
  abstract name: string;
  abstract displayName: string;
  abstract description: string;
  abstract category: ToolCategory;
  abstract priority: ToolPriority;
  abstract aliases: string[];
  abstract isBuiltIn: boolean;
  abstract isMCP: boolean;
  serverName?: string;

  abstract get schema(): ToolSchema;
  abstract getDescription(params: any): string;
  abstract execute(params: any): Promise<ToolExecuteResult>;
  abstract shouldConfirmExecute(params: any, context: any): Promise<boolean | ToolConfirmResult>;
}

// ============================================================================
// MCP Tool Class
// ============================================================================

export class MCPTool extends BaseTool {
  name: string;
  displayName: string;
  description: string;
  category: ToolCategory = ToolCategory.OTHER;
  priority: ToolPriority = ToolPriority.MEDIUM;
  aliases: string[] = [];
  isBuiltIn = false;
  isMCP = true;
  
  mcpTool: any;
  serverName: string;
  serverToolName: string;
  parameterSchemaJson: any;
  timeout?: number;
  trust?: boolean;

  private static allowlist = new Set<string>();

  constructor(
    mcpTool: any,
    serverName: string,
    serverToolName: string,
    description: string,
    parameterSchemaJson: any,
    timeout?: number,
    trust?: boolean,
    name?: string
  ) {
    super();
    this.mcpTool = mcpTool;
    this.serverName = serverName;
    this.serverToolName = serverToolName;
    this.name = name ?? this.formatToolName(serverToolName);
    this.displayName = `${serverToolName} (${serverName} MCP Server)`;
    this.description = description;
    this.parameterSchemaJson = parameterSchemaJson;
    this.timeout = timeout;
    this.trust = trust;
  }

  private formatToolName(name: string): string {
    return name.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  }

  asFullyQualifiedTool(): MCPTool {
    return new MCPTool(
      this.mcpTool,
      this.serverName,
      this.serverToolName,
      this.description,
      this.parameterSchemaJson,
      this.timeout,
      this.trust,
      `${this.serverName}__${this.serverToolName}`
    );
  }

  getDescription(params: any): string {
    return this.serverToolName;
  }

  get schema(): ToolSchema {
    return {
      name: this.name,
      description: this.description,
      parametersJsonSchema: this.parameterSchemaJson,
    };
  }

  async shouldConfirmExecute(params: any, context: any): Promise<boolean | ToolConfirmResult> {
    const serverName = this.serverName;
    const fullToolName = `${this.serverName}.${this.serverToolName}`;

    if (this.trust || MCPTool.allowlist.has(serverName) || MCPTool.allowlist.has(fullToolName)) {
      return false;
    }

    return {
      type: 'mcp',
      title: 'Confirm MCP Tool Execution',
      serverName: this.serverName,
      toolName: this.serverToolName,
      toolDisplayName: this.name,
      onConfirm: async (action: string) => {
        if (action === 'proceed_always_server') {
          MCPTool.allowlist.add(serverName);
        } else if (action === 'proceed_always_tool') {
          MCPTool.allowlist.add(fullToolName);
        }
      },
    };
  }

  private isMCPToolError(result: any): boolean {
    const response = result?.[0]?.functionResponse?.response;
    if (response) {
      const error = response?.error;
      const isError = error?.isError;
      if (error && (isError === true || isError === 'true')) {
        return true;
      }
    }
    return false;
  }

  async execute(params: any): Promise<ToolExecuteResult> {
    const { callId, ...toolParams } = params;
    const toolCalls = [{ name: this.serverToolName, args: toolParams }];

    try {
      const result = await this.mcpTool.callTool(toolCalls);
      
      if (this.isMCPToolError(result)) {
        const errorMsg = `MCP tool '${this.serverToolName}' reported tool error for function call`;
        return {
          llmContent: errorMsg,
          returnDisplay: `MCP tool '${this.serverToolName}' reported an error`,
          error: {
            message: errorMsg,
            type: 'MCP_TOOL_ERROR',
          },
        };
      }

      return {
        llmContent: this.formatMCPResponse(result),
        returnDisplay: this.formatMCPDisplay(result),
      };
    } catch (error) {
      throw error;
    }
  }

  private formatMCPResponse(result: any): string {
    if (typeof result === 'string') return result;
    return JSON.stringify(result, null, 2);
  }

  private formatMCPDisplay(result: any): string {
    if (typeof result === 'string') return result;
    return JSON.stringify(result, null, 2);
  }
}

// ============================================================================
// Command Tool Class (Discovered from project)
// ============================================================================

export class CommandTool extends BaseTool {
  name: string;
  displayName: string;
  description: string;
  category: ToolCategory = ToolCategory.OTHER;
  priority: ToolPriority = ToolPriority.LOW;
  aliases: string[] = [];
  isBuiltIn = false;
  isMCP = false;

  config: ToolConfig;
  parameterSchema: any;

  constructor(config: ToolConfig, name: string, description: string, parameterSchema: any) {
    super();
    this.name = name;
    this.displayName = name;
    this.config = config;
    this.description = this.enhanceDescription(description, name);
    this.parameterSchema = parameterSchema;
  }

  private enhanceDescription(description: string, toolName: string): string {
    const discoveryCmd = this.config.getToolDiscoveryCommand();
    const callCmd = this.config.getToolCallCommand();
    
    return `${description}

This tool was discovered from the project by executing the command \`${discoveryCmd}\` on project root.
When called, this tool will execute the command \`${callCmd} ${toolName}\` on project root.`;
  }

  getDescription(params: any): string {
    return this.displayName;
  }

  get schema(): ToolSchema {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameterSchema,
    };
  }

  async shouldConfirmExecute(params: any, context: any): Promise<boolean | ToolConfirmResult> {
    return false; // No confirmation needed for command tools
  }

  async execute(params: any): Promise<ToolExecuteResult> {
    const callCommand = this.config.getToolCallCommand();
    if (!callCommand) {
      return {
        llmContent: 'Tool call command not configured',
        returnDisplay: 'Tool call command not configured',
      };
    }
    const child = spawn(callCommand, [this.name]);
    
    if (child.stdin) {
      child.stdin.write(JSON.stringify(params));
      child.stdin.end();
    }

    let stdout = '';
    let stderr = '';
    let error: Error | null = null;
    let exitCode: number | null = null;
    let signal: string | null = null;

    await new Promise<void>((resolve) => {
      const stdoutDecoder = new StringDecoder('utf8');
      const stderrDecoder = new StringDecoder('utf8');

      const onStdout = (data: Buffer) => {
        stdout += data?.toString();
      };

      const onStderr = (data: Buffer) => {
        stderr += data?.toString();
      };

      const onError = (err: Error) => {
        error = err;
      };

      const onClose = (code: number | null, sig: string | null) => {
        exitCode = code;
        signal = sig;
        cleanup();
        resolve();
      };

      const cleanup = () => {
        if (child.stdout) child.stdout.removeListener('data', onStdout);
        if (child.stderr) child.stderr.removeListener('data', onStderr);
        child.removeListener('error', onError);
        child.removeListener('close', onClose);
      };

      if (child.stdout) child.stdout.on('data', onStdout);
      if (child.stderr) child.stderr.on('data', onStderr);
      child.on('error', onError);
      child.on('close', onClose);
    });

    if (error || exitCode !== 0 || signal || stderr) {
      const errorMsg = [
        `Stdout: ${stdout || '(empty)'}`,
        `Stderr: ${stderr || '(empty)'}`,
        `Error: ${error ? (error as Error).message : '(none)'}`,
        `Exit Code: ${exitCode ?? '(none)'}`,
        `Signal: ${signal ?? '(none)'}`,
      ].join('\n');

      return {
        llmContent: errorMsg,
        returnDisplay: errorMsg,
      };
    }

    return {
      llmContent: stdout,
      returnDisplay: stdout,
    };
  }
}

// ============================================================================
// MCP Client Manager
// ============================================================================

export class MCPClientManager {
  clients = new Map<string, any>();
  discoveryState = DiscoveryState.NOT_STARTED;

  private mcpServers: Record<string, McpServerConfig>;
  private mcpServerCommand?: string;
  private toolRegistry: ToolRegistry;
  private promptRegistry: any;
  private debugMode: boolean;
  private workspaceContext: any;
  private config: ToolConfig;

  constructor(
    mcpServers: Record<string, McpServerConfig>,
    mcpServerCommand: string | undefined,
    toolRegistry: ToolRegistry,
    promptRegistry: any,
    debugMode: boolean,
    workspaceContext: any,
    config: ToolConfig
  ) {
    this.mcpServers = mcpServers;
    this.mcpServerCommand = mcpServerCommand;
    this.toolRegistry = toolRegistry;
    this.promptRegistry = promptRegistry;
    this.debugMode = debugMode;
    this.workspaceContext = workspaceContext;
    this.config = config;
  }

  async discoverAllMcpTools(): Promise<void> {
    await this.stop();
    this.discoveryState = DiscoveryState.IN_PROGRESS;

    const configuredServers = this.config.getMcpServers();
    if (configuredServers) {
      for (const [name, config] of Object.entries(configuredServers)) {
        if (!(name in this.mcpServers)) {
          this.mcpServers[name] = config;
        }
      }
    }

    const enabledServers = Object.entries(this.mcpServers)
      .filter(([_, config]) => !config.disabled);

    const discoveryPromises = enabledServers.map(async ([name, config]) => {
      // In real implementation, would create MCP client and connect
      this.debugMode && console.log(`Discovering tools for MCP server '${name}'`);
    });

    await Promise.all(discoveryPromises);
    this.discoveryState = DiscoveryState.COMPLETED;
  }

  async initBuiltinPlaywrightMcp(): Promise<void> {
    const name = 'playwright';
    
    if (this.clients.has(name)) return;
    if (this.mcpServers[name]?.disabled) return;

    this.debugMode && console.log(`Initializing built-in playwright-mcp`);
    // In real implementation, would initialize playwright MCP client
  }

  async cleanupBuiltinPlaywrightMcp(): Promise<void> {
    const name = 'playwright';
    const client = this.clients.get(name);
    
    if (client) {
      try {
        await this.disconnectClient(name);
        this.toolRegistry.unregisterToolsByServer(name);
      } catch (error) {
        console.error(`[Playwright MCP] Error cleaning up: ${error}`);
      }
    }
  }

  async rediscoverServer(serverName: string, oauthCallback?: string): Promise<void> {
    const oldClient = this.clients.get(serverName);
    
    if (oldClient) {
      try {
        await this.disconnectClient(serverName);
        this.toolRegistry.unregisterToolsByServer(serverName);
      } catch (error) {
        console.error(`Error disconnecting old client for '${serverName}': ${error}`);
      }
    }

    await new Promise(resolve => setTimeout(resolve, 1000));

    const config = this.mcpServers[serverName];
    if (!config || config.disabled) {
      throw new Error(`Server '${serverName}' is not configured or is disabled`);
    }

    // In real implementation, would create new MCP client and discover
    this.debugMode && console.log(`Rediscovering server '${serverName}'`);
  }

  async stop(): Promise<void> {
    const stopPromises = Array.from(this.clients.entries()).map(async ([name, client]) => {
      try {
        await this.disconnectClient(name);
      } catch (error) {
        console.error(`Error stopping client '${name}': ${error}`);
      }
    });

    await Promise.all(stopPromises);
    this.clients.clear();
  }

  private async disconnectClient(name: string): Promise<void> {
    const client = this.clients.get(name);
    if (client && typeof client.disconnect === 'function') {
      await client.disconnect();
    }
    this.clients.delete(name);
  }

  getDiscoveryState(): DiscoveryState {
    return this.discoveryState;
  }
}

// ============================================================================
// Tool Registry
// ============================================================================

export class ToolRegistry {
  tools = new Map<string, BaseTool>();
  config: ToolConfig;
  mcpClientManager: MCPClientManager;

  constructor(config: ToolConfig) {
    this.config = config;
    this.mcpClientManager = new MCPClientManager(
      config.getMcpServers() ?? {},
      config.getMcpServerCommand(),
      this,
      config.getPromptRegistry(),
      config.getDebugMode(),
      config.getWorkspaceContext(),
      config
    );
  }

  /**
   * Register a tool in the registry
   */
  registerTool(tool: BaseTool): void {
    if (this.tools.has(tool.name)) {
      if (tool instanceof MCPTool) {
        // MCP tools can override with fully qualified name
        const qualifiedTool = tool.asFullyQualifiedTool();
        this.tools.set(qualifiedTool.name, qualifiedTool);
        return;
      }
      console.warn(`Tool '${tool.name}' is already registered`);
    }
    this.tools.set(tool.name, tool);
  }

  /**
   * Discover all tools from MCP servers and command-based discovery
   */
  async discoverAllTools(waitForMCP: boolean = false): Promise<void> {
    // Remove old MCP and command tools
    for (const [name, tool] of this.tools.entries()) {
      if (tool instanceof CommandTool || tool instanceof MCPTool) {
        this.tools.delete(name);
      }
    }

    await this.discoverAndRegisterToolsFromCommand();
    
    if (waitForMCP) {
      await this.mcpClientManager.discoverAllMcpTools();
    } else {
      this.startMcpDiscoveryInBackground();
    }
  }

  /**
   * Start MCP discovery in background
   */
  startMcpDiscoveryInBackground(): void {
    this.mcpClientManager.discoverAllMcpTools().catch(err => {
      console.error('Background MCP discovery failed:', err);
    });
  }

  /**
   * Discover MCP tools only
   */
  async discoverMcpTools(): Promise<void> {
    for (const [name, tool] of this.tools.entries()) {
      if (tool instanceof MCPTool) {
        this.tools.delete(name);
      }
    }
    await this.mcpClientManager.discoverAllMcpTools();
  }

  /**
   * Restart MCP servers
   */
  async restartMcpServers(): Promise<void> {
    await this.discoverMcpTools();
  }

  /**
   * Discover tools for a specific server
   */
  async discoverToolsForServer(serverName: string, oauthCallback?: string): Promise<void> {
    await this.mcpClientManager.rediscoverServer(serverName, oauthCallback);
  }

  /**
   * Remove tools for a specific server
   */
  removeToolsForServer(serverName: string): void {
    for (const [name, tool] of this.tools.entries()) {
      if (tool instanceof MCPTool && tool.serverName === serverName) {
        this.tools.delete(name);
      }
    }
  }

  /**
   * Discover and register tools from discovery command
   */
  async discoverAndRegisterToolsFromCommand(): Promise<void> {
    const discoveryCommand = this.config.getToolDiscoveryCommand();
    if (!discoveryCommand) return;

    try {
      const result = await this.executeDiscoveryCommand(discoveryCommand);
      const tools = this.parseDiscoveryOutput(result);

      for (const toolDef of tools) {
        if (!toolDef.name) {
          console.warn('Tool with no name, skipping');
          continue;
        }

        const parameters = toolDef.parameters ?? toolDef.function_declarations ?? {};
        this.registerTool(new CommandTool(
          this.config,
          toolDef.name,
          toolDef.description ?? '',
          parameters
        ));
      }
    } catch (error) {
      console.error(`Discovery command error: ${error}`);
      throw error;
    }
  }

  private async executeDiscoveryCommand(command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const parts = command.split(' ');
      const child = spawn(parts[0], parts.slice(1));

      let stdout = '';
      let stderr = '';
      const stdoutDecoder = new StringDecoder('utf8');
      const stderrDecoder = new StringDecoder('utf8');
      const maxOutputSize = 10 * 1024 * 1024;
      let stdoutSize = 0;
      let stderrSize = 0;
      let truncated = false;

      if (child.stdout) {
        child.stdout.on('data', (data: Buffer) => {
          if (!truncated) {
            stdoutSize += data.length;
            if (stdoutSize > maxOutputSize) {
              truncated = true;
              child.kill();
              return;
            }
            stdout += stdoutDecoder.write(data);
          }
        });
      }

      if (child.stderr) {
        child.stderr.on('data', (data: Buffer) => {
          stderrSize += data.length;
          stderr += stderrDecoder.write(data);
        });
      }

      child.on('error', reject);

      child.on('close', (code) => {
        stdout += stdoutDecoder.end();
        stderr += stderrDecoder.end();

        if (truncated) {
          reject(new Error(`Discovery command output exceeded size limit`));
          return;
        }

        if (code !== 0) {
          console.error(`Discovery command failed with code ${code}: ${stderr}`);
          reject(new Error(`Discovery command failed with code ${code}`));
          return;
        }

        resolve(stdout);
      });
    });
  }

  private parseDiscoveryOutput(output: string): any[] {
    const parsed = JSON.parse(output.trim());
    const tools: any[] = [];

    if (!parsed || !Array.isArray(parsed)) {
      throw new Error('Invalid discovery output format');
    }

    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;

      if (Array.isArray(item.function_declarations)) {
        tools.push(...item.function_declarations);
      } else if (Array.isArray(item.functionDeclarations)) {
        tools.push(...item.functionDeclarations);
      } else if (item.name) {
        tools.push(item);
      }
    }

    return tools;
  }

  /**
   * Get function declarations for API calls
   */
  getFunctionDeclarations(): ToolSchema[] {
    const declarations: ToolSchema[] = [];
    const canUseNetworkTools = this.canUseNetworkTools();

    this.tools.forEach((tool) => {
      // Filter network tools based on auth
      if (this.isNetworkTool(tool.name) && !canUseNetworkTools) {
        return;
      }
      declarations.push(tool.schema);
    });

    return declarations;
  }

  /**
   * Get all tools
   */
  getAllTools(): BaseTool[] {
    const canUseNetworkTools = this.canUseNetworkTools();

    return Array.from(this.tools.values())
      .filter(tool => !(this.isNetworkTool(tool.name) && !canUseNetworkTools))
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  }

  /**
   * Get tools by server name
   */
  getToolsByServer(serverName: string): BaseTool[] {
    const tools: BaseTool[] = [];
    for (const tool of this.tools.values()) {
      if (tool.serverName === serverName) {
        tools.push(tool);
      }
    }
    return tools.sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Get Playwright MCP tools
   */
  getPlaywrightMcpTools(): BaseTool[] {
    return this.getToolsByServer('playwright');
  }

  /**
   * Unregister tools by server
   */
  unregisterToolsByServer(serverName: string): void {
    const toRemove: string[] = [];
    for (const [name, tool] of this.tools.entries()) {
      if (tool.serverName === serverName) {
        toRemove.push(name);
      }
    }
    for (const name of toRemove) {
      this.tools.delete(name);
    }
  }

  /**
   * Get MCP client manager
   */
  getMcpClientManager(): MCPClientManager {
    return this.mcpClientManager;
  }

  /**
   * Get a tool by name
   */
  getTool(name: string): BaseTool | undefined {
    const canUseNetworkTools = this.canUseNetworkTools();

    // Check network tool access
    if (this.isNetworkTool(name) && !canUseNetworkTools) {
      return undefined;
    }

    const tool = this.tools.get(name);
    if (tool) {
      if (this.isNetworkTool(tool.name) && !canUseNetworkTools) {
        return undefined;
      }
      return tool;
    }

    // Check aliases
    for (const t of this.tools.values()) {
      if (t.aliases.includes(name)) {
        if (this.isNetworkTool(t.name) && !canUseNetworkTools) {
          return undefined;
        }
        return t;
      }
    }

    return undefined;
  }

  /**
   * Check if tool exists
   */
  hasTool(name: string): boolean {
    return this.getTool(name) !== undefined;
  }

  /**
   * Get canonical tool name
   */
  getCanonicalToolName(name: string): string | undefined {
    return this.getTool(name)?.name;
  }

  /**
   * Normalize tool names (resolve aliases)
   */
  normalizeToolNames(names: string[]): string[] {
    const normalized: string[] = [];
    for (const name of names) {
      const canonical = this.getCanonicalToolName(name);
      if (canonical && !normalized.includes(canonical)) {
        normalized.push(canonical);
      }
    }
    return normalized;
  }

  // Helper methods

  private canUseNetworkTools(): boolean {
    const authType = this.config.getAuthType();
    const isIFlow = this.config.isIFlowService();
    const isAone = this.config.isAoneService();
    const searchApiKey = this.config.getSearchApiKey();

    return isIFlow || isAone || (authType === AuthType.OPENAI_COMPATIBLE && !!searchApiKey);
  }

  private isNetworkTool(name: string): boolean {
    const networkTools = ['web_search', 'web_fetch', 'xinliu_web_fetch'];
    return networkTools.includes(name);
  }
}

export default ToolRegistry;
