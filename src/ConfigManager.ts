/**
 * iFlow CLI - ConfigManager Module
 * Refactored from decompiled bundle
 * 
 * Core functionality: Configuration file management and paths
 */

import * as path from 'path';
import * as fs from 'fs';
import * as crypto from 'crypto';

// ============================================================================
// Constants
// ============================================================================

export const IFLOW_DIR = '.iflow';
export const IFLOW_AONE_DIR = '.iflow-aone';
export const ACCOUNTS_FILE = 'iflow_accounts.json';
export const GOOGLE_ACCOUNTS_FILE = 'google_accounts.json';
export const TMP_DIR = 'tmp';
export const COMMANDS_DIR = 'commands';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface IFlowSettings {
  language?: 'en' | 'zh';
  theme?: 'dark' | 'light' | 'auto';
  model?: string;
  mcpServers?: Record<string, McpServerConfig>;
  hooks?: Record<string, any[]>;
  plugins?: {
    entries?: Record<string, PluginEntry>;
    allow?: string[];
  };
  permissions?: PermissionSettings;
  [key: string]: any;
}

export interface McpServerConfig {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  disabled?: boolean;
  description?: string;
  initMode?: 'on-demand' | 'always';
  url?: string;
}

export interface PluginEntry {
  enabled?: boolean;
  config?: Record<string, any>;
}

export interface PermissionSettings {
  allow?: string[];
  deny?: string[];
  defaultMode?: 'allow' | 'deny' | 'ask';
}

export interface ConfigPaths {
  globalSettings: string;
  projectSettings: string;
  globalDir: string;
  projectDir: string;
  historyDir: string;
  tempDir: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get home directory
 */
export function getHomeDir(): string {
  return process.env.HOME || process.env.USERPROFILE || '/root';
}

/**
 * Get iFlow config directory name
 */
export function getConfigDirName(): string {
  return IFLOW_DIR;
}

/**
 * Get global iFlow directory path
 */
export function getGlobalIFlowDir(): string {
  return path.join(getHomeDir(), getConfigDirName());
}

// ============================================================================
// Config Manager Class
// ============================================================================

export class ConfigManager {
  protected targetDir: string;
  protected settings: IFlowSettings = {};
  protected userSettingsPath: string;
  protected projectSettingsPath: string;

  constructor(targetDir: string) {
    this.targetDir = targetDir;
    this.userSettingsPath = this.getDefaultUserSettingsPath();
    this.projectSettingsPath = this.getDefaultProjectSettingsPath();
  }

  /**
   * Get global iFlow directory
   */
  static getGlobalIFlowDir(): string {
    return getGlobalIFlowDir();
  }

  /**
   * Get MCP OAuth tokens path
   */
  static getMcpOAuthTokensPath(): string {
    return path.join(this.getGlobalIFlowDir(), 'mcp-oauth-tokens.json');
  }

  /**
   * Get global settings path
   */
  static getGlobalSettingsPath(): string {
    return path.join(this.getGlobalIFlowDir(), 'settings.json');
  }

  /**
   * Get installation ID path
   */
  static getInstallationIdPath(): string {
    return path.join(this.getGlobalIFlowDir(), 'installation_id');
  }

  /**
   * Get iFlow accounts path
   */
  static getIFlowAccountsPath(): string {
    return path.join(this.getGlobalIFlowDir(), ACCOUNTS_FILE);
  }

  /**
   * Get user commands directory
   */
  static getUserCommandsDir(): string {
    return path.join(this.getGlobalIFlowDir(), COMMANDS_DIR);
  }

  /**
   * Get global memory file path
   */
  static getGlobalMemoryFilePath(): string {
    return path.join(this.getGlobalIFlowDir(), 'memory.md');
  }

  /**
   * Get global temp directory
   */
  static getGlobalTempDir(): string {
    return path.join(this.getGlobalIFlowDir(), TMP_DIR);
  }

  /**
   * Get OAuth credentials path
   */
  static getOAuthCredsPath(): string {
    return path.join(this.getGlobalIFlowDir(), 'oauth_creds.json');
  }

  /**
   * Get project iFlow directory
   */
  getIFlowDir(): string {
    return path.join(this.targetDir, getConfigDirName());
  }

  /**
   * Get project root
   */
  getProjectRoot(): string {
    return this.targetDir;
  }

  /**
   * Get file path hash
   */
  getFilePathHash(filePath: string): string {
    return crypto.createHash('sha256').update(filePath).digest('hex');
  }

  /**
   * Get project temp directory
   */
  getProjectTempDir(): string {
    const hash = this.getFilePathHash(this.getProjectRoot());
    return path.join(ConfigManager.getGlobalTempDir(), hash);
  }

  /**
   * Ensure project temp directory exists
   */
  ensureProjectTempDirExists(): void {
    fs.mkdirSync(this.getProjectTempDir(), { recursive: true });
  }

  /**
   * Get history directory
   */
  getHistoryDir(): string {
    const hash = this.getFilePathHash(this.getProjectRoot());
    return path.join(ConfigManager.getGlobalIFlowDir(), 'history', hash);
  }

  /**
   * Get workspace settings path
   */
  getWorkspaceSettingsPath(): string {
    return path.join(this.getIFlowDir(), 'settings.json');
  }

  /**
   * Get project commands directory
   */
  getProjectCommandsDir(): string {
    return path.join(this.getIFlowDir(), COMMANDS_DIR);
  }

  /**
   * Get project temp checkpoints directory
   */
  getProjectTempCheckpointsDir(): string {
    return path.join(this.getProjectTempDir(), 'checkpoints');
  }

  /**
   * Get extensions directory
   */
  getExtensionsDir(): string {
    return path.join(this.getIFlowDir(), 'extensions');
  }

  /**
   * Get extensions config path
   */
  getExtensionsConfigPath(): string {
    return path.join(this.getExtensionsDir(), 'iflow-extension.json');
  }

  /**
   * Get shell history file path
   */
  getHistoryFilePath(): string {
    return path.join(this.getProjectTempDir(), 'shell_history');
  }

  // Configuration Loading

  /**
   * Load configuration from files
   */
  async loadConfig(): Promise<IFlowSettings> {
    const userConfig = await this.loadConfigFromFile(this.userSettingsPath);
    const projectConfig = await this.loadConfigFromFile(this.projectSettingsPath);
    this.settings = this.mergeConfigs(userConfig, projectConfig);
    return this.settings;
  }

  /**
   * Load config from a specific file
   */
  protected async loadConfigFromFile(filePath: string): Promise<IFlowSettings> {
    try {
      if (!fs.existsSync(filePath)) return {};
      const content = fs.readFileSync(filePath, 'utf-8');
      return this.parseJsonWithComments(content);
    } catch (error) {
      console.warn(`Failed to load config from ${filePath}:`, error);
      return {};
    }
  }

  /**
   * Parse JSON with comments support
   */
  protected parseJsonWithComments(content: string): IFlowSettings {
    // Remove single-line comments
    let cleaned = content.replace(/\/\/.*$/gm, '');
    // Remove multi-line comments
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');
    // Remove trailing commas
    cleaned = cleaned.replace(/,(\s*[}\]])/g, '$1');
    
    try {
      return JSON.parse(cleaned);
    } catch (error) {
      throw new Error(`Invalid JSON in config: ${error}`);
    }
  }

  /**
   * Merge user and project configs
   */
  protected mergeConfigs(...configs: IFlowSettings[]): IFlowSettings {
    const merged: IFlowSettings = {};

    for (const config of configs) {
      for (const [key, value] of Object.entries(config)) {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            merged[key] = [...(merged[key] as any[] || []), ...value];
          } else if (typeof value === 'object' && value !== null) {
            merged[key] = { ...(merged[key] as object || {}), ...value };
          } else {
            merged[key] = value;
          }
        }
      }
    }

    return merged;
  }

  /**
   * Get default user settings path
   */
  protected getDefaultUserSettingsPath(): string {
    return path.join(getHomeDir(), getConfigDirName(), 'settings.json');
  }

  /**
   * Get default project settings path
   */
  protected getDefaultProjectSettingsPath(): string {
    return path.join(process.cwd(), getConfigDirName(), 'settings.json');
  }

  // Configuration Access

  /**
   * Get a setting value
   */
  get<K extends keyof IFlowSettings>(key: K): IFlowSettings[K] | undefined {
    return this.settings[key];
  }

  /**
   * Set a setting value
   */
  set<K extends keyof IFlowSettings>(key: K, value: IFlowSettings[K]): void {
    this.settings[key] = value;
  }

  /**
   * Get all settings
   */
  getAllSettings(): IFlowSettings {
    return { ...this.settings };
  }

  /**
   * Get MCP servers configuration
   */
  getMcpServers(): Record<string, McpServerConfig> | undefined {
    return this.settings.mcpServers;
  }

  /**
   * Get language setting
   */
  getLanguage(): 'en' | 'zh' {
    return this.settings.language || 'en';
  }

  /**
   * Get theme setting
   */
  getTheme(): 'dark' | 'light' | 'auto' {
    return this.settings.theme || 'auto';
  }

  /**
   * Get model setting
   */
  getModel(): string | undefined {
    return this.settings.model;
  }

  /**
   * Get hooks configuration
   */
  getHooks(): Record<string, any[]> | undefined {
    return this.settings.hooks;
  }

  /**
   * Get plugins configuration
   */
  getPlugins(): IFlowSettings['plugins'] {
    return this.settings.plugins;
  }

  /**
   * Get permissions configuration
   */
  getPermissions(): PermissionSettings | undefined {
    return this.settings.permissions;
  }

  // Configuration Saving

  /**
   * Save settings to file
   */
  async saveSettings(settings: IFlowSettings, pathType: 'user' | 'project' = 'user'): Promise<void> {
    const filePath = pathType === 'user' 
      ? this.userSettingsPath 
      : this.projectSettingsPath;

    // Ensure directory exists
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf-8');
    this.settings = settings;
  }

  /**
   * Save user settings
   */
  async saveUserSettings(settings: Partial<IFlowSettings>): Promise<void> {
    const current = await this.loadConfig();
    const merged = { ...current, ...settings };
    await this.saveSettings(merged, 'user');
  }

  /**
   * Save project settings
   */
  async saveProjectSettings(settings: Partial<IFlowSettings>): Promise<void> {
    const current = await this.loadConfig();
    const merged = { ...current, ...settings };
    await this.saveSettings(merged, 'project');
  }

  // Config File Checks

  /**
   * Check if config files exist
   */
  async checkConfigFiles(): Promise<{
    userConfigExists: boolean;
    projectConfigExists: boolean;
    userConfigPath: string;
    projectConfigPath: string;
  }> {
    return {
      userConfigExists: fs.existsSync(this.userSettingsPath),
      projectConfigExists: fs.existsSync(this.projectSettingsPath),
      userConfigPath: this.userSettingsPath,
      projectConfigPath: this.projectSettingsPath,
    };
  }

  /**
   * Get all config paths
   */
  getConfigPaths(): ConfigPaths {
    return {
      globalSettings: ConfigManager.getGlobalSettingsPath(),
      projectSettings: this.getWorkspaceSettingsPath(),
      globalDir: ConfigManager.getGlobalIFlowDir(),
      projectDir: this.getIFlowDir(),
      historyDir: this.getHistoryDir(),
      tempDir: this.getProjectTempDir(),
    };
  }

  // Config Watching

  /**
   * Watch config files for changes
   */
  watchConfig(callback: (config: IFlowSettings) => void): () => void {
    const watchers: fs.FSWatcher[] = [];

    const reloadConfig = async () => {
      try {
        const config = await this.loadConfig();
        callback(config);
      } catch (error) {
        console.warn('Failed to reload config:', error);
      }
    };

    if (fs.existsSync(this.userSettingsPath)) {
      watchers.push(fs.watch(this.userSettingsPath, reloadConfig));
    }

    if (fs.existsSync(this.projectSettingsPath)) {
      watchers.push(fs.watch(this.projectSettingsPath, reloadConfig));
    }

    return () => {
      watchers.forEach(w => w.close());
    };
  }

  // Utility Methods

  /**
   * Clear all settings
   */
  clear(): void {
    this.settings = {};
  }

  /**
   * Reload configuration
   */
  async reload(): Promise<IFlowSettings> {
    return this.loadConfig();
  }

  /**
   * Check if running in a specific environment
   */
  static isDocker(): boolean {
    try {
      fs.statSync('/.dockerenv');
      return true;
    } catch {
      return false;
    }
  }

  static isWSL(): boolean {
    if (process.platform !== 'linux') return false;
    
    try {
      const content = fs.readFileSync('/proc/version', 'utf8').toLowerCase();
      return content.includes('microsoft');
    } catch {
      return false;
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalConfigManager: ConfigManager | null = null;

/**
 * Get global config manager instance
 */
export function getConfigManager(projectRoot?: string): ConfigManager {
  if (!globalConfigManager) {
    globalConfigManager = new ConfigManager(projectRoot || process.cwd());
  }
  return globalConfigManager;
}

/**
 * Reset global config manager
 */
export function resetConfigManager(): void {
  globalConfigManager = null;
}

export default ConfigManager;
