/**
 * iFlow CLI - HookManager Module
 * Refactored from decompiled bundle
 * 
 * Core functionality: Hook lifecycle management and execution
 */

import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// ============================================================================
// Types and Interfaces
// ============================================================================

/**
 * Hook event types
 */
export enum HookEventType {
  PreToolUse = 'PreToolUse',
  PostToolUse = 'PostToolUse',
  Stop = 'Stop',
  SubagentStop = 'SubagentStop',
  SetUpEnvironment = 'SetUpEnvironment',
  SessionStart = 'SessionStart',
  SessionEnd = 'SessionEnd',
  UserPromptSubmit = 'UserPromptSubmit',
  Notification = 'Notification',
}

/**
 * Command execution type
 */
export enum ExecutionType {
  SHELL = 'shell',
  PYTHON_INLINE = 'python_inline',
  PYTHON_SCRIPT = 'python_script',
  NODE_INLINE = 'node_inline',
  NODE_SCRIPT = 'node_script',
  SCRIPT_FILE = 'script_file',
  DIRECT_EXECUTABLE = 'direct_executable',
}

/**
 * Hook configuration
 */
export interface HookConfig {
  type: 'command';
  command: string;
  timeout?: number;
}

/**
 * Event hook configuration
 */
export interface EventHookConfig {
  matcher?: string;
  hooks: HookConfig[];
}

/**
 * Hook execution context
 */
export interface HookExecutionContext {
  sessionId: string;
  transcriptPath: string;
  cwd: string;
  projectDir?: string;
}

/**
 * Hook execution result
 */
export interface HookResult {
  success: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  blocked: boolean;
  duration: number;
  decision?: 'approve' | 'block';
  reason?: string;
  hookSpecificOutput?: any;
  modifiedToolResponse?: any;
}

/**
 * Hook input for tool events
 */
export interface ToolHookInput {
  session_id: string;
  transcript_path: string;
  cwd: string;
  hook_event_name: HookEventType;
  tool_name: string;
  tool_name_alias?: string[];
  tool_input: any;
  tool_response?: any;
  tool_desc?: string;
  tool_schema?: any;
}

/**
 * Permission decision result
 */
export interface PermissionDecision {
  decision: 'allow' | 'deny';
  reason?: string;
}

/**
 * Analyzed command structure
 */
export interface AnalyzedCommand {
  executionType: ExecutionType;
  executable: string;
  args: string[];
  needsShell?: boolean;
  interpreter?: string;
  scriptContent?: string;
}

// ============================================================================
// Command Analyzer Class
// ============================================================================

export class CommandAnalyzer {
  private static readonly DANGEROUS_PATTERNS = [
    /rm\s+-rf\s+\//,
    /:\(\)\{[^}]*\}/,
    /eval\s+.*\$/,
    /chmod\s+\+s/,
    /sudo\s+/,
    /su\s+/,
  ];

  private static readonly KNOWN_INTERPRETERS = [
    'python', 'python3', 'python2', 'node', 'nodejs',
    'bash', 'sh', 'zsh', 'fish', 'ruby', 'perl', 'php', 'go', 'ts-node',
  ];

  private static readonly SCRIPT_EXTENSIONS: Record<string, string> = {
    '.py': 'python3',
    '.js': 'node',
    '.ts': 'ts-node',
    '.sh': 'bash',
    '.bash': 'bash',
    '.zsh': 'zsh',
    '.rb': 'ruby',
    '.pl': 'perl',
    '.php': 'php',
    '.go': 'go run',
  };

  /**
   * Analyze a command to determine execution type
   */
  static analyzeCommand(command: string): AnalyzedCommand {
    const trimmed = command.trim();

    // Python inline
    if (trimmed.startsWith('python3 -c ') || trimmed.startsWith('python -c ')) {
      const interpreter = trimmed.startsWith('python3') ? 'python3' : 'python';
      const match = trimmed.match(/python[3]?\s+-c\s+["'](.*)["']/);
      const scriptContent = match ? match[1] : trimmed.substring(trimmed.indexOf('-c ') + 3);
      return {
        executionType: ExecutionType.PYTHON_INLINE,
        executable: interpreter,
        args: ['-c', scriptContent],
        interpreter,
        scriptContent,
      };
    }

    // Node inline
    if (trimmed.startsWith('node -e ') || trimmed.startsWith('node --eval ')) {
      const match = trimmed.match(/node\s+(?:-e|--eval)\s+["'](.*)["']/);
      const scriptContent = match ? match[1] : trimmed.substring(trimmed.indexOf('-e ') + 3);
      return {
        executionType: ExecutionType.NODE_INLINE,
        executable: 'node',
        args: ['-e', scriptContent],
        interpreter: 'node',
        scriptContent,
      };
    }

    // Script file detection
    const scriptFile = this.detectScriptFile(trimmed);
    if (scriptFile) return scriptFile;

    // Complex shell command
    if (this.isComplexShellCommand(trimmed)) {
      return {
        executionType: ExecutionType.SHELL,
        executable: 'bash',
        args: ['-c', trimmed],
        needsShell: true,
      };
    }

    // Simple command
    const parsed = this.parseSimpleCommand(trimmed);
    if (parsed.length > 0) {
      return {
        executionType: ExecutionType.DIRECT_EXECUTABLE,
        executable: parsed[0],
        args: parsed.slice(1),
        needsShell: false,
      };
    }

    return {
      executionType: ExecutionType.SHELL,
      executable: 'bash',
      args: ['-c', trimmed],
      needsShell: true,
    };
  }

  /**
   * Detect if command is a script file
   */
  private static detectScriptFile(command: string): AnalyzedCommand | null {
    const parts = command.split(/\s+/);
    const first = parts[0];

    if (this.isScriptFilePath(first)) {
      const ext = path.extname(first).toLowerCase();
      const interpreter = this.SCRIPT_EXTENSIONS[ext];
      if (interpreter) {
        return {
          executionType: ExecutionType.SCRIPT_FILE,
          executable: interpreter,
          args: [first, ...parts.slice(1)],
          interpreter,
        };
      }
    }

    // Interpreter + script pattern
    if (parts.length >= 2) {
      const interpreter = parts[0];
      const scriptPath = parts[1];
      if (this.isKnownInterpreter(interpreter) && this.isScriptFilePath(scriptPath)) {
        return {
          executionType: this.getScriptTypeFromInterpreter(interpreter),
          executable: interpreter,
          args: parts.slice(1),
          interpreter,
        };
      }
    }

    return null;
  }

  private static isScriptFilePath(filepath: string): boolean {
    const extensions = Object.keys(this.SCRIPT_EXTENSIONS);
    const ext = path.extname(filepath).toLowerCase();
    if (!extensions.includes(ext)) return false;

    try {
      const resolved = this.resolvePath(filepath);
      return fs.existsSync(resolved) && fs.statSync(resolved).isFile();
    } catch {
      return true;
    }
  }

  private static isKnownInterpreter(name: string): boolean {
    return this.KNOWN_INTERPRETERS.includes(name);
  }

  private static getScriptTypeFromInterpreter(interpreter: string): ExecutionType {
    if (interpreter.startsWith('python')) return ExecutionType.PYTHON_SCRIPT;
    if (interpreter === 'node' || interpreter === 'nodejs' || interpreter === 'ts-node') {
      return ExecutionType.NODE_SCRIPT;
    }
    return ExecutionType.SCRIPT_FILE;
  }

  private static isComplexShellCommand(command: string): boolean {
    const complexPatterns = ['|', '&&', '||', ';', '>', '>>', '<', '`', '$(', '{', '~', '*', '?', '['];
    return complexPatterns.some(p => command.includes(p));
  }

  private static parseSimpleCommand(command: string): string[] {
    const trimmed = command.trim();
    const parts: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < trimmed.length; i++) {
      const char = trimmed[i];

      if (!inQuotes && (char === '"' || char === "'")) {
        inQuotes = true;
        quoteChar = char;
      } else if (inQuotes && char === quoteChar) {
        inQuotes = false;
        quoteChar = '';
      } else if (!inQuotes && /\s/.test(char)) {
        if (current.length > 0) {
          parts.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }

    if (current.length > 0) parts.push(current);
    return parts.filter(p => p.length > 0);
  }

  static resolvePath(filepath: string): string {
    if (filepath.startsWith('-')) return filepath;
    if (filepath.startsWith('~/')) {
      return path.join(os.homedir(), filepath.slice(2));
    }
    if (filepath.startsWith('./') || filepath.startsWith('../') || filepath.startsWith('/')) {
      return path.resolve(filepath);
    }
    return filepath;
  }

  static isCommandSafe(command: string): boolean {
    return !this.DANGEROUS_PATTERNS.some(p => p.test(command));
  }

  static sanitizeForLogging(command: string): string {
    return command.replace(/(-p|--password|--token|--key)\s+\S+/gi, '$1 [REDACTED]');
  }

  static getCommandTypeDescription(analyzed: AnalyzedCommand): string {
    switch (analyzed.executionType) {
      case ExecutionType.PYTHON_INLINE:
        return `Python inline script (${analyzed.interpreter})`;
      case ExecutionType.PYTHON_SCRIPT:
        return `Python script (${analyzed.interpreter})`;
      case ExecutionType.NODE_INLINE:
        return 'Node.js inline script';
      case ExecutionType.NODE_SCRIPT:
        return 'Node.js script';
      case ExecutionType.SCRIPT_FILE:
        return `Script file (${analyzed.interpreter})`;
      case ExecutionType.DIRECT_EXECUTABLE:
        return `Direct executable (${analyzed.executable})`;
      case ExecutionType.SHELL:
        return 'Shell command (bash)';
      default:
        return 'Unknown command type';
    }
  }
}

// ============================================================================
// Command Executor Class
// ============================================================================

export class CommandExecutor {
  /**
   * Execute a single command
   */
  static async execute(
    hook: HookConfig,
    input: string,
    options: { cwd?: string; env?: Record<string, string> } = {}
  ): Promise<HookResult> {
    const startTime = Date.now();
    const timeout = (options.cwd ? 60000 : hook.timeout || 60000);
    const analyzed = CommandAnalyzer.analyzeCommand(hook.command);

    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const child = this.createChildProcess(analyzed, options);
      const timeoutId = setTimeout(() => {
        timedOut = true;
        child.kill('SIGTERM');
        setTimeout(() => {
          if (!child.killed) child.kill('SIGKILL');
        }, 5000);
      }, timeout);

      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        stderr += data.toString();
      });

      // Write input to stdin
      if (child.stdin && !child.stdin.destroyed && child.stdin.writable) {
        try {
          child.stdin.write(input);
          child.stdin.end();
        } catch (e: any) {
          clearTimeout(timeoutId);
          resolve({
            success: false,
            exitCode: 127,
            stdout: '',
            stderr: `Failed to write to stdin: ${e.message}`,
            blocked: false,
            duration: Date.now() - startTime,
          });
          return;
        }
      }

      child.on('close', (code, signal) => {
        clearTimeout(timeoutId);
        const duration = Date.now() - startTime;
        let exitCode = code ?? 1;

        if (timedOut) {
          exitCode = 124;
          stderr += `\nCommand timed out after ${timeout / 1000} seconds`;
        }

        if (signal && !timedOut) {
          exitCode = 128 + this.getSignalNumber(signal);
          stderr += `\nProcess killed by signal: ${signal}`;
        }

        const success = exitCode === 0;
        const blocked = exitCode === 2;

        resolve({
          success,
          exitCode,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          blocked,
          duration,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timeoutId);
        resolve({
          success: false,
          exitCode: 127,
          stdout: '',
          stderr: `Failed to execute command: ${err.message}`,
          blocked: false,
          duration: Date.now() - startTime,
        });
      });
    });
  }

  /**
   * Execute multiple hooks in sequence
   */
  static async executeAll(
    hooks: HookConfig[],
    input: string,
    options: { cwd?: string; env?: Record<string, string> } = {}
  ): Promise<HookResult[]> {
    const results: HookResult[] = [];

    for (const hook of hooks) {
      const result = await this.execute(hook, input, options);
      results.push(result);
      if (result.blocked) break;
    }

    return results;
  }

  private static createChildProcess(
    analyzed: AnalyzedCommand,
    options: { cwd?: string; env?: Record<string, string> }
  ): ReturnType<typeof spawn> {
    const spawnOptions: any = {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ['pipe', 'pipe', 'pipe'],
    };

    if (analyzed.needsShell || analyzed.executionType === ExecutionType.SHELL) {
      return spawn('bash', analyzed.args, spawnOptions);
    }

    const resolvedArgs = analyzed.args.map(a => CommandAnalyzer.resolvePath(a));
    return spawn(analyzed.executable, resolvedArgs, spawnOptions);
  }

  private static getSignalNumber(signal: string): number {
    const signals: Record<string, number> = {
      SIGTERM: 15,
      SIGKILL: 9,
      SIGINT: 2,
      SIGQUIT: 3,
      SIGUSR1: 10,
      SIGUSR2: 12,
    };
    return signals[signal] || 1;
  }
}

// ============================================================================
// Hook Input Formatter Class
// ============================================================================

export class HookInputFormatter {
  static formatInput(input: any): string {
    try {
      return JSON.stringify(input, null, 2);
    } catch (e) {
      throw new Error(`Failed to serialize hook input: ${e}`);
    }
  }

  static processOutput(result: HookResult): { shouldBlock: boolean; userMessage?: string; logMessage: string } {
    const { success, exitCode, stdout, stderr } = result;

    if (success && exitCode === 0) {
      return {
        shouldBlock: false,
        userMessage: stdout || undefined,
        logMessage: `Hook executed successfully in ${result.duration}ms`,
      };
    }

    if (exitCode === 2) {
      return {
        shouldBlock: true,
        userMessage: stderr || 'Hook blocked execution',
        logMessage: `Hook blocked execution with exit code 2: ${stderr}`,
      };
    }

    return {
      shouldBlock: false,
      userMessage: stderr || `Hook failed with exit code ${exitCode}`,
      logMessage: `Hook failed with exit code ${exitCode}: ${stderr}`,
    };
  }

  static sanitizeOutput(output: string): string {
    if (!output) return output;
    
    let sanitized = output;
    // Redact base64 tokens
    sanitized = sanitized.replace(/([A-Za-z0-9+/]{40,}={0,2})/g, '[REDACTED_TOKEN]');
    // Redact sensitive keys
    sanitized = sanitized.replace(/(password|passwd|pwd|token|key|secret)[=:\s]+([^\s]+)/gi, '$1=[REDACTED]');
    // Replace home directory
    sanitized = sanitized.replace(new RegExp(process.env.HOME || '/home/\\w+', 'g'), '~');
    
    return sanitized;
  }
}

// ============================================================================
// Hook Matcher Class
// ============================================================================

export class HookMatcher {
  static matches(toolName: string, matcher?: string): boolean {
    if (!matcher || matcher === '' || matcher === '*') return true;

    if (!this.isRegexPattern(matcher)) {
      return toolName === matcher;
    }

    try {
      return new RegExp(matcher).test(toolName);
    } catch (e) {
      console.warn(`Invalid regex pattern "${matcher}":`, e);
      return toolName === matcher;
    }
  }

  static matchesWithAliases(toolName: string, aliases: string[], matcher?: string): boolean {
    if (this.matches(toolName, matcher)) return true;
    return aliases.some(alias => this.matches(alias, matcher));
  }

  private static isRegexPattern(pattern: string): boolean {
    return /[|\\^$.*+?()[\]{}]/.test(pattern);
  }

  static isMcpTool(toolName: string): boolean {
    return toolName.startsWith('mcp__');
  }

  static parseMcpToolName(toolName: string): { server: string; tool: string } | null {
    if (!this.isMcpTool(toolName)) return null;

    const parts = toolName.split('__');
    if (parts.length >= 3 && parts[0] === 'mcp') {
      return {
        server: parts[1],
        tool: parts.slice(2).join('__'),
      };
    }
    return null;
  }
}

// ============================================================================
// Hook Executor Class
// ============================================================================

export class HookExecutor {
  static async execute(
    hooks: HookConfig[],
    input: any,
    context: HookExecutionContext
  ): Promise<HookResult[]> {
    if (hooks.length === 0) return [];

    const formattedInput = HookInputFormatter.formatInput(input);
    const options = {
      cwd: context.cwd,
      env: this.buildEnvironment(context),
    };

    const results = await CommandExecutor.executeAll(hooks, formattedInput, options);
    this.logExecution(hooks, results, context);

    return results.map(r => this.parseHookOutput(r));
  }

  private static buildEnvironment(context: HookExecutionContext): Record<string, string> {
    const env: Record<string, string> = {
      ...process.env,
      IFLOW_SESSION_ID: context.sessionId,
      IFLOW_TRANSCRIPT_PATH: context.transcriptPath,
      IFLOW_CWD: context.cwd,
    };

    if (context.projectDir) {
      env.IFLOW_PROJECT_DIR = context.projectDir;
    }

    return env;
  }

  private static logExecution(
    hooks: HookConfig[],
    results: HookResult[],
    context: HookExecutionContext
  ): void {
    if (process.env.IFLOW_DEBUG_HOOKS !== 'true') return;

    console.log(`[HookExecutor] Executed ${results.length} hooks for session ${context.sessionId}`);

    for (let i = 0; i < results.length; i++) {
      const hook = hooks[i];
      const result = results[i];
      const sanitizedCmd = CommandAnalyzer.sanitizeForLogging(hook.command);
      const analyzed = CommandAnalyzer.analyzeCommand(hook.command);
      const typeDesc = CommandAnalyzer.getCommandTypeDescription(analyzed);

      console.log(`[HookExecutor] Hook ${i + 1} (${typeDesc}): ${sanitizedCmd}`);
      console.log(`[HookExecutor] Result: ${result.success ? 'SUCCESS' : 'FAILED'} (${result.duration}ms)`);
      if (result.blocked) console.log('[HookExecutor] Hook blocked execution');
    }
  }

  static wouldBlock(results: HookResult[]): boolean {
    return results.some(r => {
      if (r.hookSpecificOutput?.hookEventName === HookEventType.PreToolUse) {
        return r.hookSpecificOutput.permissionDecision === 'deny';
      }
      return r.decision === 'block' || r.blocked;
    });
  }

  static parseHookOutput(result: HookResult): HookResult {
    const parsed = this.extractJsonFromStdout(result.stdout);

    if (parsed.modifiedToolResponse) {
      return {
        ...result,
        modifiedToolResponse: parsed.modifiedToolResponse,
        decision: parsed.decision,
        reason: parsed.reason,
        hookSpecificOutput: parsed.hookSpecificOutput,
      };
    }

    if (parsed.decision || parsed.reason) {
      return {
        ...result,
        decision: parsed.decision,
        reason: parsed.reason,
        hookSpecificOutput: parsed.hookSpecificOutput,
      };
    }

    return result;
  }

  private static extractJsonFromStdout(stdout: string): any {
    const trimmed = stdout.trim();

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.decision || parsed.reason || parsed.tool_response) {
          return {
            hasJsonOutput: true,
            hookSpecificOutput: parsed.hookSpecificOutput,
            decision: parsed.decision,
            reason: parsed.reason,
            modifiedToolResponse: parsed.tool_response?.result,
          };
        }
      } catch {}
    }

    return { hasJsonOutput: false, cleanedStdout: stdout };
  }

  static validateCommands(hooks: HookConfig[]): string[] {
    const errors: string[] = [];

    for (let i = 0; i < hooks.length; i++) {
      const hook = hooks[i];

      if (!hook.command || hook.command.trim().length === 0) {
        errors.push(`Hook ${i + 1}: Command cannot be empty`);
      }

      if (!CommandAnalyzer.isCommandSafe(hook.command)) {
        errors.push(`Hook ${i + 1}: Command contains potentially dangerous patterns`);
      }

      if (hook.timeout !== undefined && (hook.timeout <= 0 || hook.timeout > 3600)) {
        errors.push(`Hook ${i + 1}: Timeout must be between 1 and 3600 seconds`);
      }
    }

    return errors;
  }
}

// ============================================================================
// Hook Manager Class
// ============================================================================

export class HookManager {
  private configs: Record<HookEventType, EventHookConfig[]> = {
    [HookEventType.PreToolUse]: [],
    [HookEventType.PostToolUse]: [],
    [HookEventType.Stop]: [],
    [HookEventType.SubagentStop]: [],
    [HookEventType.SetUpEnvironment]: [],
    [HookEventType.SessionStart]: [],
    [HookEventType.SessionEnd]: [],
    [HookEventType.UserPromptSubmit]: [],
    [HookEventType.Notification]: [],
  };

  /**
   * Load hook configurations
   */
  loadConfigs(configs: Partial<Record<HookEventType, EventHookConfig[]>>): void {
    for (const eventType of Object.values(HookEventType)) {
      if (configs[eventType]) {
        this.configs[eventType] = configs[eventType]!;
      }
    }
  }

  /**
   * Get configurations for an event type
   */
  getConfigs(eventType: HookEventType): EventHookConfig[] {
    return this.configs[eventType] || [];
  }

  /**
   * Execute PreToolUse hooks
   */
  async executePreToolUse(
    toolName: string,
    toolInput: any,
    context: HookExecutionContext,
    aliases: string[] = []
  ): Promise<HookResult[]> {
    const configs = this.getConfigs(HookEventType.PreToolUse);
    if (configs.length === 0) return [];

    const results: HookResult[] = [];

    for (const config of configs) {
      if (!this.shouldExecuteHook(toolName, config.matcher, aliases)) continue;

      const input: ToolHookInput = {
        session_id: context.sessionId,
        transcript_path: context.transcriptPath,
        cwd: context.cwd,
        hook_event_name: HookEventType.PreToolUse,
        tool_name: toolName,
        tool_name_alias: aliases.length > 0 ? aliases : undefined,
        tool_input: toolInput,
        tool_desc: '',
        tool_schema: {},
      };

      try {
        const hookResults = await HookExecutor.execute(config.hooks, input, context);
        results.push(...hookResults);

        if (HookExecutor.wouldBlock(hookResults)) break;
      } catch (e) {
        console.warn('PreToolUse hook execution failed:', e);
        results.push({
          success: false,
          exitCode: 1,
          stdout: '',
          stderr: `Hook execution failed: ${e}`,
          blocked: false,
          duration: 0,
        });
      }
    }

    return results;
  }

  /**
   * Execute PostToolUse hooks
   */
  async executePostToolUse(
    toolName: string,
    toolInput: any,
    toolResponse: any,
    context: HookExecutionContext,
    aliases: string[] = []
  ): Promise<HookResult[]> {
    const configs = this.getConfigs(HookEventType.PostToolUse);
    if (configs.length === 0) return [];

    const results: HookResult[] = [];

    for (const config of configs) {
      if (!this.shouldExecuteHook(toolName, config.matcher, aliases)) continue;

      const input: ToolHookInput = {
        session_id: context.sessionId,
        transcript_path: context.transcriptPath,
        cwd: context.cwd,
        hook_event_name: HookEventType.PostToolUse,
        tool_name: toolName,
        tool_name_alias: aliases.length > 0 ? aliases : undefined,
        tool_input: toolInput,
        tool_response: toolResponse,
        tool_desc: '',
        tool_schema: {},
      };

      try {
        const hookResults = await HookExecutor.execute(config.hooks, input, context);
        results.push(...hookResults);
      } catch (e) {
        console.warn('PostToolUse hook execution failed:', e);
      }
    }

    return results;
  }

  /**
   * Execute SessionStart hooks
   */
  async executeSessionStart(context: HookExecutionContext): Promise<HookResult[]> {
    const configs = this.getConfigs(HookEventType.SessionStart);
    if (configs.length === 0) return [];

    const results: HookResult[] = [];
    const input = {
      session_id: context.sessionId,
      transcript_path: context.transcriptPath,
      cwd: context.cwd,
      hook_event_name: HookEventType.SessionStart,
    };

    for (const config of configs) {
      try {
        const hookResults = await HookExecutor.execute(config.hooks, input, context);
        results.push(...hookResults);
      } catch (e) {
        console.warn('SessionStart hook execution failed:', e);
      }
    }

    return results;
  }

  /**
   * Execute SessionEnd hooks
   */
  async executeSessionEnd(context: HookExecutionContext): Promise<HookResult[]> {
    const configs = this.getConfigs(HookEventType.SessionEnd);
    if (configs.length === 0) return [];

    const results: HookResult[] = [];
    const input = {
      session_id: context.sessionId,
      transcript_path: context.transcriptPath,
      cwd: context.cwd,
      hook_event_name: HookEventType.SessionEnd,
    };

    for (const config of configs) {
      try {
        const hookResults = await HookExecutor.execute(config.hooks, input, context);
        results.push(...hookResults);
      } catch (e) {
        console.warn('SessionEnd hook execution failed:', e);
      }
    }

    return results;
  }

  /**
   * Execute SubagentStop hooks
   */
  async executeSubagentStop(context: HookExecutionContext): Promise<HookResult[]> {
    const configs = this.getConfigs(HookEventType.SubagentStop);
    if (configs.length === 0) return [];

    const results: HookResult[] = [];
    const input = {
      session_id: context.sessionId,
      transcript_path: context.transcriptPath,
      cwd: context.cwd,
      hook_event_name: HookEventType.SubagentStop,
    };

    for (const config of configs) {
      try {
        const hookResults = await HookExecutor.execute(config.hooks, input, context);
        results.push(...hookResults);
      } catch (e) {
        console.warn('SubagentStop hook execution failed:', e);
      }
    }

    return results;
  }

  /**
   * Check if a hook should execute based on matcher
   */
  private shouldExecuteHook(toolName: string, matcher?: string, aliases: string[] = []): boolean {
    return HookMatcher.matchesWithAliases(toolName, aliases, matcher);
  }

  /**
   * Check if hooks would block execution
   */
  wouldBlock(results: HookResult[]): boolean {
    return HookExecutor.wouldBlock(results);
  }

  /**
   * Get permission decision from PreToolUse results
   */
  getPermissionDecision(results: HookResult[]): PermissionDecision {
    for (const result of results) {
      if (result.hookSpecificOutput?.hookEventName === HookEventType.PreToolUse) {
        const output = result.hookSpecificOutput;
        return {
          decision: output.permissionDecision === 'deny' ? 'deny' : 'allow',
          reason: output.permissionDecisionReason,
        };
      }

      if (result.decision) {
        return {
          decision: result.decision === 'approve' ? 'allow' : 'deny',
          reason: result.reason,
        };
      }

      if (result.blocked) {
        return {
          decision: 'deny',
          reason: result.stderr || 'Hook blocked execution',
        };
      }
    }

    return { decision: 'allow' };
  }

  /**
   * Validate all configurations
   */
  validateConfigs(): string[] {
    const errors: string[] = [];

    for (const eventType of Object.values(HookEventType)) {
      const configs = this.configs[eventType];
      for (let i = 0; i < configs.length; i++) {
        const config = configs[i];
        const prefix = `${eventType}[${i}]`;

        if (!config.hooks || !Array.isArray(config.hooks) || config.hooks.length === 0) {
          errors.push(`${prefix}: hooks must be a non-empty array`);
          continue;
        }

        const hookErrors = HookExecutor.validateCommands(config.hooks);
        errors.push(...hookErrors.map(e => `${prefix}: ${e}`));
      }
    }

    return errors;
  }

  /**
   * Clear all configurations
   */
  clear(): void {
    for (const eventType of Object.values(HookEventType)) {
      this.configs[eventType] = [];
    }
  }
}

export default HookManager;
