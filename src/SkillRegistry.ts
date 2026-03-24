/**
 * iFlow CLI - SkillRegistry Module
 * Refactored from decompiled bundle
 * 
 * Core functionality: Skill scanning, registration, and caching
 */

import { promises as fs, existsSync, mkdirSync, readdirSync, readFileSync } from 'fs';
import * as path from 'path';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface SkillFrontmatter {
  name?: string;
  Name?: string;
  description?: string;
  Description?: string;
  license?: string;
  License?: string;
  [key: string]: any;
}

export interface Skill {
  name: string;
  description: string;
  license?: string;
  content: string;
  location: 'global' | 'project';
  filePath: string;
  baseDirectory: string;
}

export interface SkillRegistryStats {
  size: number;
  lastScanTime: number;
  isValid: boolean;
  ttlRemaining: number;
}

export interface SkillCacheStats {
  size: number;
  lastScanTime: number;
  isValid: boolean;
  ttlRemaining: number;
}

export interface DirectoryPaths {
  global: string;
  project: string;
}

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Get the home directory
 */
function getHomeDir(): string {
  return process.env.HOME || process.env.USERPROFILE || '/root';
}

/**
 * Get the config directory name
 */
function getConfigDirName(): string {
  return '.iflow';
}

/**
 * Parse frontmatter from markdown content
 */
function parseFrontmatter(content: string): { frontmatter: SkillFrontmatter; content: string } {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);

  if (!match) {
    return {
      frontmatter: {},
      content: content.trim(),
    };
  }

  const frontmatterText = match[1];
  const bodyContent = match[2];
  const frontmatter: SkillFrontmatter = {};

  // Parse YAML-like frontmatter
  const lines = frontmatterText.split('\n');
  for (const line of lines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex > 0) {
      const key = line.slice(0, colonIndex).trim();
      const value = line.slice(colonIndex + 1).trim();
      // Remove quotes if present
      const cleanValue = value.replace(/^["']|["']$/g, '');
      frontmatter[key] = cleanValue;
    }
  }

  return {
    frontmatter,
    content: bodyContent.trim(),
  };
}

/**
 * Check if a directory entry is a valid skill directory
 */
async function isValidSkillDirectory(basePath: string, entry: any): Promise<boolean> {
  if (!entry.isDirectory()) return false;
  
  // Check if it's a hidden directory (starts with .)
  if (entry.name.startsWith('.')) return false;
  
  // Check if SKILL.md exists
  const skillFile = path.join(basePath, entry.name, 'SKILL.md');
  try {
    await fs.access(skillFile);
    return true;
  } catch {
    return false;
  }
}

// ============================================================================
// Skill Scanner Class
// ============================================================================

export class SkillScanner {
  globalSkillsDir: string;
  projectSkillsDir: string;

  constructor(projectRoot?: string) {
    this.globalSkillsDir = path.join(getHomeDir(), getConfigDirName(), 'skills');
    
    if (projectRoot) {
      this.projectSkillsDir = path.join(projectRoot, getConfigDirName(), 'skills');
    } else {
      this.projectSkillsDir = path.join(process.cwd(), getConfigDirName(), 'skills');
    }
  }

  /**
   * Scan all skill directories and return found skills
   */
  async scan(): Promise<Skill[]> {
    const skills = new Map<string, Skill>();

    // Scan global skills first
    try {
      const globalSkills = await this.scanDirectory(this.globalSkillsDir, true);
      for (const skill of globalSkills) {
        skills.set(skill.name, skill);
      }
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        console.warn('Error scanning global skills directory:', error);
      }
    }

    // Scan project skills (can override global)
    try {
      const projectSkills = await this.scanDirectory(this.projectSkillsDir, false);
      for (const skill of projectSkills) {
        // Project skills only added if not already defined globally
        if (!skills.has(skill.name)) {
          skills.set(skill.name, skill);
        }
      }
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        console.warn('Error scanning project skills directory:', error);
      }
    }

    return Array.from(skills.values());
  }

  /**
   * Scan a single directory for skills
   */
  private async scanDirectory(dirPath: string, isGlobal: boolean): Promise<Skill[]> {
    const skills: Skill[] = [];

    try {
      const entries = await fs.readdir(dirPath, { withFileTypes: true });

      for (const entry of entries) {
        if (await isValidSkillDirectory(dirPath, entry)) {
          const skillPath = path.join(dirPath, entry.name);
          const skillFile = path.join(skillPath, 'SKILL.md');

          try {
            const skill = await this.parseSkillFile(skillFile, skillPath, isGlobal);
            if (skill) {
              skills.push(skill);
            }
          } catch (error) {
            // Ignore parse errors
          }
        }
      }
    } catch (error: any) {
      if (error?.code !== 'ENOENT') {
        throw error;
      }
    }

    return skills;
  }

  /**
   * Parse a SKILL.md file
   */
  private async parseSkillFile(
    filePath: string,
    baseDirectory: string,
    isGlobal: boolean
  ): Promise<Skill | null> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      const { frontmatter, content: bodyContent } = parseFrontmatter(content);

      const name = frontmatter.name || frontmatter.Name;
      if (!name) {
        console.warn(`Skill file ${filePath} missing 'name' field in frontmatter`);
        return null;
      }

      const description = frontmatter.description || frontmatter.Description || '';
      const license = frontmatter.license || frontmatter.License;

      return {
        name: String(name),
        description: String(description),
        license: license ? String(license) : undefined,
        content: bodyContent.trim(),
        location: isGlobal ? 'global' : 'project',
        filePath,
        baseDirectory,
      };
    } catch (error) {
      console.error(`Error parsing skill file ${filePath}:`, error);
      return null;
    }
  }

  /**
   * Ensure skill directories exist
   */
  async ensureDirectories(): Promise<void> {
    try {
      await fs.mkdir(this.globalSkillsDir, { recursive: true });
      await fs.mkdir(this.projectSkillsDir, { recursive: true });
    } catch (error) {
      console.error('Error creating skill directories:', error);
    }
  }

  /**
   * Get directory paths
   */
  getDirectoryPaths(): DirectoryPaths {
    return {
      global: this.globalSkillsDir,
      project: this.projectSkillsDir,
    };
  }
}

// ============================================================================
// Skill Config Cache Class
// ============================================================================

export class SkillConfigCache {
  cache = new Map<string, any>();
  lastScanTime = 0;
  CACHE_TTL = 300000; // 5 minutes

  scanner: SkillScanner;

  constructor(projectRoot?: string) {
    this.scanner = new SkillScanner(projectRoot);
  }

  /**
   * Get all skills (with caching)
   */
  async getSkills(): Promise<Skill[]> {
    const now = Date.now();

    if (this.isCacheValid(now)) {
      const cached = this.cache.get('skills');
      if (cached) {
        return cached;
      }
    }

    const skills = await this.scanner.scan();
    this.cache.set('skills', skills);
    this.lastScanTime = now;

    return skills;
  }

  /**
   * Get a specific skill by name
   */
  async getSkill(name: string): Promise<Skill | undefined> {
    const skills = await this.getSkills();
    return skills.find((skill) => skill.name === name);
  }

  /**
   * Refresh cache
   */
  async refresh(): Promise<Skill[]> {
    this.invalidate();
    return this.getSkills();
  }

  /**
   * Invalidate cache
   */
  invalidate(): void {
    this.cache.clear();
    this.lastScanTime = 0;
  }

  /**
   * Check if cache is still valid
   */
  isCacheValid(currentTime: number): boolean {
    return currentTime - this.lastScanTime < this.CACHE_TTL;
  }

  /**
   * Get cache statistics
   */
  getStats(): SkillCacheStats {
    const now = Date.now();
    const ttlRemaining = Math.max(0, this.CACHE_TTL - (now - this.lastScanTime));

    return {
      size: this.cache.size,
      lastScanTime: this.lastScanTime,
      isValid: this.isCacheValid(now),
      ttlRemaining,
    };
  }

  /**
   * Set cache TTL
   */
  setTTL(ttlMs: number): void {
    (this as any).CACHE_TTL = ttlMs;
  }

  /**
   * Get the underlying scanner
   */
  getScanner(): SkillScanner {
    return this.scanner;
  }
}

// ============================================================================
// Skill Registry Class
// ============================================================================

export class SkillRegistry {
  skills = new Map<string, Skill>();
  scanner: SkillScanner;

  constructor(projectRoot?: string) {
    this.scanner = new SkillScanner(projectRoot);
  }

  /**
   * Register a skill
   */
  register(skill: Skill): void {
    this.skills.set(skill.name, skill);
  }

  /**
   * Get a skill by name
   */
  get(name: string): Skill | undefined {
    return this.skills.get(name);
  }

  /**
   * Get all registered skills
   */
  getAll(): Skill[] {
    return Array.from(this.skills.values());
  }

  /**
   * Check if skill exists
   */
  has(name: string): boolean {
    return this.skills.has(name);
  }

  /**
   * Unregister a skill
   */
  unregister(name: string): boolean {
    return this.skills.delete(name);
  }

  /**
   * Clear all skills
   */
  clear(): void {
    this.skills.clear();
  }

  /**
   * Get number of registered skills
   */
  get size(): number {
    return this.skills.size;
  }

  /**
   * Scan directories and register all found skills
   */
  async scanAndRegister(): Promise<Skill[]> {
    const skills = await this.scanner.scan();

    for (const skill of skills) {
      this.register(skill);
    }

    return skills;
  }

  /**
   * Get directory paths for skills
   */
  getDirectoryPaths(): DirectoryPaths {
    return this.scanner.getDirectoryPaths();
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let globalSkillRegistry: SkillRegistry | null = null;

/**
 * Get the global skill registry instance
 */
export function getSkillRegistry(projectRoot?: string): SkillRegistry {
  if (!globalSkillRegistry) {
    globalSkillRegistry = new SkillRegistry(projectRoot);
  }
  return globalSkillRegistry;
}

/**
 * Reset the global skill registry
 */
export function resetSkillRegistry(): void {
  if (globalSkillRegistry) {
    globalSkillRegistry.clear();
  }
  globalSkillRegistry = null;
}

/**
 * Create a skill config cache
 */
export function createSkillConfigCache(projectRoot?: string): SkillConfigCache {
  return new SkillConfigCache(projectRoot);
}

export default SkillRegistry;
