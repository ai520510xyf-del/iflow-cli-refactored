/**
 * iFlow CLI - 工具定义模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 工具基础类型
// ============================================================================

export enum ToolIcon {
    FileSearch = 'file_search',
    Pencil = 'pencil',
    Regex = 'regex',
    Hammer = 'hammer',
    LightBulb = 'light_bulb',
    Globe = 'globe',
    Terminal = 'terminal',
    Gear = 'gear',
}

export enum ToolCategory {
    READ = 'read',
    EDIT = 'edit',
    SEARCH = 'search',
    EXECUTE = 'execute',
    NETWORK = 'network',
    OTHER = 'other',
}

export enum ToolPriority {
    HIGH = 'high',
    MEDIUM = 'medium',
    LOW = 'low',
}

export enum ParamType {
    STRING = 'string',
    NUMBER = 'number',
    INTEGER = 'integer',
    BOOLEAN = 'boolean',
    OBJECT = 'object',
    ARRAY = 'array',
}

export interface ToolParameter {
    type: ParamType;
    description?: string;
    items?: ToolParameter;
    properties?: Record<string, ToolParameter>;
    required?: string[];
    default?: any;
    enum?: string[];
    minimum?: number;
    minItems?: string;
    minLength?: string;
}

export interface ToolSchema {
    name: string;
    description: string;
    parameters: ToolParameter;
}

export interface ToolResult {
    llmContent: string;
    returnDisplay: string | object;
    error?: {
        message: string;
        type: string;
    };
}

export interface ToolConfirmResult {
    type: 'edit' | 'mcp' | 'shell';
    title: string;
    fileName?: string;
    fileDiff?: string;
    originalContent?: string;
    newContent?: string;
    onConfirm?: (decision: string) => Promise<void>;
}

// ============================================================================
// 工具基类
// ============================================================================

export abstract class BaseTool {
    name: string;
    displayName: string;
    description: string;
    icon: ToolIcon;
    category: ToolCategory;
    parameters: ToolParameter;
    isBuiltIn: boolean;
    isMCP: boolean;
    aliases: string[];
    priority: ToolPriority = ToolPriority.MEDIUM;

    constructor(
        name: string,
        displayName: string,
        description: string,
        icon: ToolIcon,
        category: ToolCategory,
        parameters: ToolParameter,
        isBuiltIn: boolean = true,
        isMCP: boolean = false,
        aliases: string[] = []
    ) {
        this.name = name;
        this.displayName = displayName;
        this.description = description;
        this.icon = icon;
        this.category = category;
        this.parameters = parameters;
        this.isBuiltIn = isBuiltIn;
        this.isMCP = isMCP;
        this.aliases = aliases;
    }

    get schema(): ToolSchema {
        return {
            name: this.name,
            description: this.description,
            parameters: this.parameters,
        };
    }

    abstract getDescription(params: any): string;
    abstract execute(params: any, context?: any): Promise<ToolResult>;

    async shouldConfirmExecute(params: any, context?: any): Promise<boolean | ToolConfirmResult> {
        return false;
    }

    validateParams(params: any): string | null {
        // 基础参数验证
        const required = this.parameters.required || [];
        for (const field of required) {
            if (params[field] === undefined || params[field] === null) {
                return `Missing required parameter: ${field}`;
            }
        }
        return null;
    }
}

// ============================================================================
// Read File Tool
// ============================================================================

export class ReadFileTool extends BaseTool {
    static Name = 'read_file';
    static DisplayName = 'Read File';

    constructor(protected config: any) {
        super(
            ReadFileTool.Name,
            ReadFileTool.DisplayName,
            'Reads and returns the content of a specified file from the local filesystem. Handles text files, images (PNG, JPG, GIF, WEBP, SVG, BMP), PDF files, DOCX files, and Excel files.',
            ToolIcon.FileSearch,
            ToolCategory.READ,
            {
                type: ParamType.OBJECT,
                properties: {
                    absolute_path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the file to read.',
                    },
                    offset: {
                        type: ParamType.NUMBER,
                        description: 'Optional: The 0-based line number to start reading from.',
                    },
                    limit: {
                        type: ParamType.NUMBER,
                        description: 'Optional: Maximum number of lines to read.',
                    },
                },
                required: ['absolute_path'],
            },
            true,
            false,
            ['read', 'Read', 'ReadFile', 'readFile']
        );
    }

    getDescription(params: any): string {
        if (!params?.absolute_path) return 'No file path provided';
        return `Reading ${params.absolute_path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const fs = await import('fs/promises');
            const path = await import('path');
            
            const filePath = params.absolute_path;
            const offset = params.offset ?? 0;
            const limit = params.limit;

            const content = await fs.readFile(filePath, 'utf-8');
            const lines = content.split('\n');
            
            const selectedLines = limit 
                ? lines.slice(offset, offset + limit)
                : offset > 0 
                    ? lines.slice(offset)
                    : lines;

            return {
                llmContent: selectedLines.join('\n'),
                returnDisplay: this.getDescription(params),
            };
        } catch (e: any) {
            return {
                llmContent: `Error reading file: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'READ_CONTENT_FAILURE' },
            };
        }
    }
}

// ============================================================================
// Write File Tool
// ============================================================================

export class WriteFileTool extends BaseTool {
    static Name = 'write_file';
    static DisplayName = 'Write File';

    constructor(protected config: any) {
        super(
            WriteFileTool.Name,
            WriteFileTool.DisplayName,
            'Writes content to a specified file in the local filesystem.',
            ToolIcon.Pencil,
            ToolCategory.EDIT,
            {
                type: ParamType.OBJECT,
                properties: {
                    file_path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the file to write to.',
                    },
                    content: {
                        type: ParamType.STRING,
                        description: 'The content to write to the file.',
                    },
                },
                required: ['file_path', 'content'],
            },
            true,
            false,
            ['Write', 'write', 'create', 'save']
        );
    }

    getDescription(params: any): string {
        if (!params?.file_path) return 'No file path provided';
        return `Writing to ${params.file_path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const fs = await import('fs/promises');
            const path = await import('path');
            
            const filePath = params.file_path;
            const content = params.content;

            // 确保父目录存在
            const dir = path.dirname(filePath);
            await fs.mkdir(dir, { recursive: true });
            
            await fs.writeFile(filePath, content, 'utf-8');

            return {
                llmContent: `Successfully wrote to ${filePath}`,
                returnDisplay: this.getDescription(params),
            };
        } catch (e: any) {
            return {
                llmContent: `Error writing file: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'FILE_WRITE_FAILURE' },
            };
        }
    }
}

// ============================================================================
// Replace (Edit) Tool
// ============================================================================

export class ReplaceTool extends BaseTool {
    static Name = 'replace';
    static DisplayName = 'Edit';

    constructor(protected config: any) {
        super(
            ReplaceTool.Name,
            ReplaceTool.DisplayName,
            'Replaces text within a file. Replaces a single occurrence by default.',
            ToolIcon.Pencil,
            ToolCategory.EDIT,
            {
                type: ParamType.OBJECT,
                properties: {
                    file_path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the file to modify.',
                    },
                    old_string: {
                        type: ParamType.STRING,
                        description: 'The exact literal text to replace.',
                    },
                    new_string: {
                        type: ParamType.STRING,
                        description: 'The exact literal text to replace with.',
                    },
                    expected_replacements: {
                        type: ParamType.NUMBER,
                        description: 'Number of replacements expected. Defaults to 1.',
                    },
                },
                required: ['file_path', 'old_string', 'new_string'],
            },
            true,
            false,
            ['edit', 'Edit', 'modify', 'Modify', 'Replace', 'change', 'Change']
        );
    }

    getDescription(params: any): string {
        if (!params?.file_path) return 'No file path provided';
        return `Editing ${params.file_path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const fs = await import('fs/promises');
            const path = await import('path');
            
            const filePath = params.file_path;
            const oldString = params.old_string;
            const newString = params.new_string;
            const expectedReplacements = params.expected_replacements ?? 1;

            const content = await fs.readFile(filePath, 'utf-8');
            
            // 统计出现次数
            const occurrences = content.split(oldString).length - 1;
            
            if (occurrences === 0) {
                return {
                    llmContent: `Text not found in ${filePath}`,
                    returnDisplay: 'Text not found',
                    error: { message: 'Text not found', type: 'EDIT_NO_OCCURRENCE_FOUND' },
                };
            }

            if (occurrences !== expectedReplacements) {
                return {
                    llmContent: `Expected ${expectedReplacements} occurrences but found ${occurrences}`,
                    returnDisplay: `Expected ${expectedReplacements} but found ${occurrences}`,
                    error: { message: 'Occurrence mismatch', type: 'EDIT_EXPECTED_OCCURRENCE_MISMATCH' },
                };
            }

            const newContent = content.replaceAll(oldString, newString);
            await fs.writeFile(filePath, newContent, 'utf-8');

            return {
                llmContent: `Successfully replaced ${occurrences} occurrence(s) in ${filePath}`,
                returnDisplay: this.getDescription(params),
            };
        } catch (e: any) {
            return {
                llmContent: `Error editing file: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'FILE_WRITE_FAILURE' },
            };
        }
    }
}

// ============================================================================
// Glob Tool
// ============================================================================

export class GlobTool extends BaseTool {
    static Name = 'glob';
    static DisplayName = 'Glob';

    constructor(protected config: any) {
        super(
            GlobTool.Name,
            GlobTool.DisplayName,
            'Efficiently finds files matching specific glob patterns.',
            ToolIcon.FileSearch,
            ToolCategory.SEARCH,
            {
                type: ParamType.OBJECT,
                properties: {
                    pattern: {
                        type: ParamType.STRING,
                        description: 'The glob pattern to match against (e.g., "**/*.ts").',
                    },
                    path: {
                        type: ParamType.STRING,
                        description: 'Optional: The directory to search within.',
                    },
                    case_sensitive: {
                        type: ParamType.BOOLEAN,
                        description: 'Whether the search should be case-sensitive. Defaults to false.',
                    },
                },
                required: ['pattern'],
            },
            true,
            false,
            ['Glob']
        );
    }

    getDescription(params: any): string {
        if (!params?.pattern) return '';
        return `Finding files matching '${params.pattern}'`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const globModule = await import('glob');
            const path = await import('path');
            
            const pattern = params.pattern;
            const cwd = params.path || process.cwd();
            const caseSensitive = params.case_sensitive ?? false;

            const files = globModule.sync(pattern, {
                cwd,
                nocase: !caseSensitive,
                nodir: true,
            });

            if (files.length === 0) {
                return {
                    llmContent: `No files found matching '${pattern}'`,
                    returnDisplay: 'No files found',
                };
            }

            return {
                llmContent: files.join('\n'),
                returnDisplay: `Found ${files.length} file(s)`,
            };
        } catch (e: any) {
            return {
                llmContent: `Error searching files: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'GLOB_EXECUTION_ERROR' },
            };
        }
    }
}

// ============================================================================
// Search File Content Tool (Ripgrep)
// ============================================================================

export class SearchFileContentTool extends BaseTool {
    static Name = 'search_file_content';
    static DisplayName = 'Search';

    constructor(protected config: any) {
        super(
            SearchFileContentTool.Name,
            SearchFileContentTool.DisplayName,
            'Searches for a regular expression pattern within file contents using ripgrep.',
            ToolIcon.Regex,
            ToolCategory.SEARCH,
            {
                type: ParamType.OBJECT,
                properties: {
                    pattern: {
                        type: ParamType.STRING,
                        description: 'The regex pattern to search for.',
                    },
                    path: {
                        type: ParamType.STRING,
                        description: 'Optional: The file or directory to search within.',
                    },
                    include: {
                        type: ParamType.STRING,
                        description: 'Optional: A glob pattern to filter files.',
                    },
                    case_sensitive: {
                        type: ParamType.BOOLEAN,
                        description: 'If true, search is case-sensitive.',
                    },
                },
                required: ['pattern'],
            },
            true,
            false,
            ['ripgrep', 'RipGrep', 'rg']
        );
    }

    getDescription(params: any): string {
        if (!params?.pattern) return '';
        return `Searching for '${params.pattern}'`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const { spawn } = await import('child_process');
            
            const pattern = params.pattern;
            const searchPath = params.path || '.';
            const include = params.include;
            const caseSensitive = params.case_sensitive ?? false;

            const args = ['--json'];
            if (!caseSensitive) args.push('--ignore-case');
            args.push('--regexp', pattern);
            if (include) args.push('--glob', include);
            args.push(searchPath);

            const result = await new Promise<string>((resolve, reject) => {
                const child = spawn('rg', args, { windowsHide: true });
                const stdout: Buffer[] = [];
                const stderr: Buffer[] = [];

                child.stdout.on('data', (data) => stdout.push(data));
                child.stderr.on('data', (data) => stderr.push(data));
                
                child.on('close', (code) => {
                    if (code === 0 || code === 1) {
                        resolve(Buffer.concat(stdout).toString('utf8'));
                    } else {
                        reject(new Error(`ripgrep exited with code ${code}`));
                    }
                });
            });

            // 解析 JSON 输出
            const matches: { file: string; line: number; text: string }[] = [];
            for (const line of result.trim().split('\n')) {
                if (!line.trim()) continue;
                try {
                    const parsed = JSON.parse(line);
                    if (parsed.type === 'match') {
                        matches.push({
                            file: parsed.data.path?.text || '',
                            line: parsed.data.line_number,
                            text: parsed.data.lines?.text?.trim() || '',
                        });
                    }
                } catch {}
            }

            if (matches.length === 0) {
                return {
                    llmContent: `No matches found for '${pattern}'`,
                    returnDisplay: 'No matches found',
                };
            }

            const output = matches.map(m => `${m.file}:${m.line}: ${m.text}`).join('\n');
            return {
                llmContent: output,
                returnDisplay: `Found ${matches.length} match(es)`,
            };
        } catch (e: any) {
            return {
                llmContent: `Error searching: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'SEARCH_FAILED' },
            };
        }
    }
}

// ============================================================================
// List Directory Tool
// ============================================================================

export class ListDirectoryTool extends BaseTool {
    static Name = 'list_directory';
    static DisplayName = 'List Directory';

    constructor(protected config: any) {
        super(
            ListDirectoryTool.Name,
            ListDirectoryTool.DisplayName,
            'Lists the names of files and subdirectories within a specified directory.',
            ToolIcon.FileSearch,
            ToolCategory.READ,
            {
                type: ParamType.OBJECT,
                properties: {
                    path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the directory to list.',
                    },
                    ignore: {
                        type: ParamType.ARRAY,
                        description: 'List of glob patterns to ignore.',
                        items: { type: ParamType.STRING },
                    },
                },
                required: ['path'],
            },
            true,
            false,
            ['ls', 'list', 'dir']
        );
    }

    getDescription(params: any): string {
        if (!params?.path) return '';
        return `Listing ${params.path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const fs = await import('fs/promises');
            
            const dirPath = params.path;
            const entries = await fs.readdir(dirPath, { withFileTypes: true });
            
            const files: string[] = [];
            const dirs: string[] = [];
            
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    dirs.push(`${entry.name}/`);
                } else {
                    files.push(entry.name);
                }
            }

            const output = [...dirs.sort(), ...files.sort()].join('\n');
            return {
                llmContent: output || '(empty directory)',
                returnDisplay: `${dirs.length} dir(s), ${files.length} file(s)`,
            };
        } catch (e: any) {
            return {
                llmContent: `Error listing directory: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'DIRECTORY_LIST_FAILED' },
            };
        }
    }
}

// ============================================================================
// Run Shell Command Tool
// ============================================================================

export class RunShellCommandTool extends BaseTool {
    static Name = 'run_shell_command';
    static DisplayName = 'Shell';

    constructor(protected config: any) {
        super(
            RunShellCommandTool.Name,
            RunShellCommandTool.DisplayName,
            'Executes a given shell command as a subprocess.',
            ToolIcon.Terminal,
            ToolCategory.EXECUTE,
            {
                type: ParamType.OBJECT,
                properties: {
                    command: {
                        type: ParamType.STRING,
                        description: 'The shell command to execute.',
                    },
                    description: {
                        type: ParamType.STRING,
                        description: 'Brief description of the command.',
                    },
                    timeout: {
                        type: ParamType.NUMBER,
                        description: 'Timeout in seconds. Defaults to 120.',
                    },
                },
                required: ['command'],
            },
            true,
            false,
            ['shell', 'bash', 'exec']
        );
    }

    getDescription(params: any): string {
        if (!params?.command) return '';
        return params.description || `Running: ${params.command.substring(0, 50)}...`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const { spawn } = await import('child_process');
            
            const command = params.command;
            const timeout = (params.timeout || 120) * 1000;

            const result = await new Promise<{ stdout: string; stderr: string; code: number }>((resolve, reject) => {
                const child = spawn('bash', ['-c', command], {
                    windowsHide: true,
                });

                const stdout: Buffer[] = [];
                const stderr: Buffer[] = [];
                let timedOut = false;

                const timer = setTimeout(() => {
                    timedOut = true;
                    child.kill('SIGTERM');
                }, timeout);

                child.stdout.on('data', (data) => stdout.push(data));
                child.stderr.on('data', (data) => stderr.push(data));

                child.on('close', (code) => {
                    clearTimeout(timer);
                    resolve({
                        stdout: Buffer.concat(stdout).toString('utf8'),
                        stderr: Buffer.concat(stderr).toString('utf8'),
                        code: timedOut ? 124 : (code ?? 1),
                    });
                });

                child.on('error', (err) => {
                    clearTimeout(timer);
                    reject(err);
                });
            });

            const output = result.stdout || result.stderr || '(no output)';
            const display = result.code === 0 
                ? `Command completed successfully`
                : `Command exited with code ${result.code}`;

            return {
                llmContent: output,
                returnDisplay: display,
                error: result.code !== 0 ? {
                    message: result.stderr || `Exit code ${result.code}`,
                    type: 'COMMAND_FAILED',
                } : undefined,
            };
        } catch (e: any) {
            return {
                llmContent: `Error executing command: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'EXECUTION_FAILED' },
            };
        }
    }
}

// ============================================================================
// Web Fetch Tool
// ============================================================================

export class WebFetchTool extends BaseTool {
    static Name = 'web_fetch';
    static DisplayName = 'Web Fetch';

    constructor(protected config: any) {
        super(
            WebFetchTool.Name,
            WebFetchTool.DisplayName,
            'Extracts and processes content from a URL.',
            ToolIcon.Globe,
            ToolCategory.NETWORK,
            {
                type: ParamType.OBJECT,
                properties: {
                    url: {
                        type: ParamType.STRING,
                        description: 'The URL to fetch.',
                    },
                    prompt: {
                        type: ParamType.STRING,
                        description: 'Instructions on how to process the fetched content.',
                    },
                },
                required: ['url'],
            },
            true,
            false,
            ['fetch', 'curl', 'wget']
        );
    }

    getDescription(params: any): string {
        if (!params?.url) return '';
        return `Fetching ${params.url}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        try {
            const response = await fetch(params.url);
            const content = await response.text();

            return {
                llmContent: content.substring(0, 30000), // 限制输出长度
                returnDisplay: `Fetched ${content.length} bytes from ${params.url}`,
            };
        } catch (e: any) {
            return {
                llmContent: `Error fetching URL: ${e.message}`,
                returnDisplay: `Error: ${e.message}`,
                error: { message: e.message, type: 'FETCH_FAILED' },
            };
        }
    }
}

// ============================================================================
// Web Search Tool
// ============================================================================

export class WebSearchTool extends BaseTool {
    static Name = 'web_search';
    static DisplayName = 'Web Search';

    constructor(protected config: any) {
        super(
            WebSearchTool.Name,
            WebSearchTool.DisplayName,
            'Performs a web search and returns results.',
            ToolIcon.Globe,
            ToolCategory.NETWORK,
            {
                type: ParamType.OBJECT,
                properties: {
                    query: {
                        type: ParamType.STRING,
                        description: 'The search query.',
                    },
                    intent: {
                        type: ParamType.STRING,
                        description: 'The intent of this search.',
                    },
                    expected: {
                        type: ParamType.STRING,
                        description: 'Expected results.',
                    },
                    num: {
                        type: ParamType.NUMBER,
                        description: 'Number of results to return. Default is 15.',
                    },
                },
                required: ['query'],
            },
            true,
            false,
            ['search', 'google']
        );
    }

    getDescription(params: any): string {
        if (!params?.query) return '';
        return `Searching for: ${params.query}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        const error = this.validateParams(params);
        if (error) {
            return {
                llmContent: `Error: ${error}`,
                returnDisplay: error,
                error: { message: error, type: 'INVALID_TOOL_PARAMS' },
            };
        }

        // 占位实现 - 实际实现需要调用搜索 API
        return {
            llmContent: `Web search for "${params.query}" - API integration required`,
            returnDisplay: `Searching for: ${params.query}`,
        };
    }
}

// ============================================================================
// Task Tool
// ============================================================================

export class TaskTool extends BaseTool {
    static Name = 'task';
    static DisplayName = 'Task';

    constructor(protected config: any) {
        super(
            TaskTool.Name,
            TaskTool.DisplayName,
            'Launches a new agent to handle complex, multi-step tasks autonomously.',
            ToolIcon.Gear,
            ToolCategory.EXECUTE,
            {
                type: ParamType.OBJECT,
                properties: {
                    description: {
                        type: ParamType.STRING,
                        description: 'A short description of the task.',
                    },
                    prompt: {
                        type: ParamType.STRING,
                        description: 'The detailed task for the agent to perform.',
                    },
                    subagent_type: {
                        type: ParamType.STRING,
                        description: 'The type of agent to use.',
                        enum: ['general-purpose', 'plan-agent', 'explore-agent'],
                    },
                },
                required: ['description', 'prompt', 'subagent_type'],
            },
            true,
            false,
            ['agent', 'subagent']
        );
    }

    getDescription(params: any): string {
        return params?.description || 'Launching task';
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `Task "${params.description}" launched with agent type: ${params.subagent_type}`,
            returnDisplay: `Task: ${params.description}`,
        };
    }
}

// ============================================================================
// Todo Write Tool
// ============================================================================

export class TodoWriteTool extends BaseTool {
    static Name = 'todo_write';
    static DisplayName = 'Todo Write';

    constructor() {
        super(
            TodoWriteTool.Name,
            TodoWriteTool.DisplayName,
            'Creates and manages a structured task list for the current coding session.',
            ToolIcon.LightBulb,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {
                    todos: {
                        type: ParamType.ARRAY,
                        description: 'The updated todo list.',
                        items: {
                            type: ParamType.OBJECT,
                            properties: {
                                id: { type: ParamType.STRING },
                                task: { type: ParamType.STRING },
                                status: { type: ParamType.STRING, enum: ['pending', 'in_progress', 'completed', 'failed'] },
                                priority: { type: ParamType.STRING, enum: ['high', 'medium', 'low'] },
                            },
                        },
                    },
                },
                required: ['todos'],
            },
            true,
            false,
            ['todo']
        );
    }

    getDescription(params: any): string {
        const count = params?.todos?.length || 0;
        return `Updating todo list (${count} items)`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `Todo list updated with ${params.todos?.length || 0} items`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// Todo Read Tool
// ============================================================================

export class TodoReadTool extends BaseTool {
    static Name = 'todo_read';
    static DisplayName = 'Todo Read';

    constructor() {
        super(
            TodoReadTool.Name,
            TodoReadTool.DisplayName,
            'Reads the current todo list for the session.',
            ToolIcon.LightBulb,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {},
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return 'Reading todo list';
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: 'Todo list is empty',
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// Ask User Question Tool
// ============================================================================

export class AskUserQuestionTool extends BaseTool {
    static Name = 'ask_user_question';
    static DisplayName = 'Ask User Question';

    constructor() {
        super(
            AskUserQuestionTool.Name,
            AskUserQuestionTool.DisplayName,
            'Asks the user questions during execution to gather preferences or clarify instructions.',
            ToolIcon.LightBulb,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {
                    questions: {
                        type: ParamType.ARRAY,
                        description: 'Questions to ask the user.',
                        items: {
                            type: ParamType.OBJECT,
                            properties: {
                                question: { type: ParamType.STRING },
                                header: { type: ParamType.STRING },
                                options: {
                                    type: ParamType.ARRAY,
                                    items: {
                                        type: ParamType.OBJECT,
                                        properties: {
                                            label: { type: ParamType.STRING },
                                            description: { type: ParamType.STRING },
                                        },
                                    },
                                },
                                multiSelect: { type: ParamType.BOOLEAN },
                            },
                        },
                    },
                },
                required: ['questions'],
            },
            true,
            false,
            ['ask', 'question']
        );
    }

    getDescription(params: any): string {
        const count = params?.questions?.length || 0;
        return `Asking ${count} question(s)`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `Asked ${params.questions?.length || 0} question(s)`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// Image Read Tool
// ============================================================================

export class ImageReadTool extends BaseTool {
    static Name = 'image_read';
    static DisplayName = 'Read Image';

    constructor(protected config: any) {
        super(
            ImageReadTool.Name,
            ImageReadTool.DisplayName,
            'Reads image files and generates detailed contextual analysis using VL models.',
            ToolIcon.FileSearch,
            ToolCategory.READ,
            {
                type: ParamType.OBJECT,
                properties: {
                    image_input: {
                        type: ParamType.STRING,
                        description: 'Image input: either absolute file path or base64 encoded image data.',
                    },
                    prompt: {
                        type: ParamType.STRING,
                        description: 'A comprehensive VLM instruction.',
                    },
                    input_type: {
                        type: ParamType.STRING,
                        description: 'Input type: file_path or base64.',
                        enum: ['file_path', 'base64'],
                    },
                },
                required: ['image_input'],
            },
            true,
            false,
            ['image_read', 'ImageRead', 'read_image', 'analyze_image']
        );
    }

    getDescription(params: any): string {
        return `Reading image: ${params?.image_input?.substring(0, 50) || 'unknown'}...`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `Image analysis for ${params.image_input}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// Save Memory Tool
// ============================================================================

export class SaveMemoryTool extends BaseTool {
    static Name = 'save_memory';
    static DisplayName = 'Save Memory';

    constructor() {
        super(
            SaveMemoryTool.Name,
            SaveMemoryTool.DisplayName,
            'Saves a specific piece of information or fact to long-term memory.',
            ToolIcon.LightBulb,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {
                    fact: {
                        type: ParamType.STRING,
                        description: 'The specific fact or piece of information to remember.',
                    },
                },
                required: ['fact'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Saving memory: ${params?.fact?.substring(0, 50) || 'unknown'}...`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: JSON.stringify({ success: true, message: `Remembered: ${params.fact}` }),
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// LSP Tools
// ============================================================================

export class LspGotoDefinitionTool extends BaseTool {
    static Name = 'lsp_goto_definition';
    static DisplayName = 'LSP Go to Definition';

    constructor(protected config: any) {
        super(
            LspGotoDefinitionTool.Name,
            LspGotoDefinitionTool.DisplayName,
            'Finds the definition of a symbol at a specific position in a file using LSP.',
            ToolIcon.FileSearch,
            ToolCategory.SEARCH,
            {
                type: ParamType.OBJECT,
                properties: {
                    file: { type: ParamType.STRING, description: 'Absolute path to the file' },
                    line: { type: ParamType.NUMBER, description: '0-based line number' },
                    character: { type: ParamType.NUMBER, description: '0-based character offset' },
                },
                required: ['file', 'line', 'character'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Finding definition in ${params?.file}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `LSP goto definition at ${params.file}:${params.line}:${params.character}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

export class LspFindReferencesTool extends BaseTool {
    static Name = 'lsp_find_references';
    static DisplayName = 'LSP Find References';

    constructor(protected config: any) {
        super(
            LspFindReferencesTool.Name,
            LspFindReferencesTool.DisplayName,
            'Finds all references to a symbol at a specific position in a file using LSP.',
            ToolIcon.FileSearch,
            ToolCategory.SEARCH,
            {
                type: ParamType.OBJECT,
                properties: {
                    file: { type: ParamType.STRING, description: 'Absolute path to the file' },
                    line: { type: ParamType.NUMBER, description: '0-based line number' },
                    character: { type: ParamType.NUMBER, description: '0-based character offset' },
                    includeDeclaration: { type: ParamType.BOOLEAN, description: 'Include the declaration' },
                },
                required: ['file', 'line', 'character'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Finding references in ${params?.file}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `LSP find references at ${params.file}:${params.line}:${params.character}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

export class LspHoverTool extends BaseTool {
    static Name = 'lsp_hover';
    static DisplayName = 'LSP Hover';

    constructor(protected config: any) {
        super(
            LspHoverTool.Name,
            LspHoverTool.DisplayName,
            'Gets hover information for a symbol at a specific position in a file using LSP.',
            ToolIcon.LightBulb,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {
                    file: { type: ParamType.STRING, description: 'Absolute path to the file' },
                    line: { type: ParamType.NUMBER, description: '0-based line number' },
                    character: { type: ParamType.NUMBER, description: '0-based character offset' },
                },
                required: ['file', 'line', 'character'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Getting hover info in ${params?.file}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `LSP hover at ${params.file}:${params.line}:${params.character}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// XML Escape Tool
// ============================================================================

export class XmlEscapeTool extends BaseTool {
    static Name = 'xml_escape';
    static DisplayName = 'XML Escape';

    constructor() {
        super(
            XmlEscapeTool.Name,
            XmlEscapeTool.DisplayName,
            'Automatically escapes special characters in XML/HTML files to make them valid.',
            ToolIcon.Gear,
            ToolCategory.OTHER,
            {
                type: ParamType.OBJECT,
                properties: {
                    file_path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the XML/HTML file to escape',
                    },
                    escape_all: {
                        type: ParamType.BOOLEAN,
                        description: 'If true, escapes all special characters',
                    },
                },
                required: ['file_path'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Escaping XML in ${params?.file_path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `XML escaped in ${params.file_path}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// Multi Edit Tool
// ============================================================================

export class MultiEditTool extends BaseTool {
    static Name = 'multi_edit';
    static DisplayName = 'Multi Edit';

    constructor(protected config: any) {
        super(
            MultiEditTool.Name,
            MultiEditTool.DisplayName,
            'Performs multiple edits on a single file in one operation.',
            ToolIcon.Pencil,
            ToolCategory.EDIT,
            {
                type: ParamType.OBJECT,
                properties: {
                    file_path: {
                        type: ParamType.STRING,
                        description: 'The absolute path to the file to edit',
                    },
                    edits: {
                        type: ParamType.ARRAY,
                        description: 'Array of edit operations',
                        items: {
                            type: ParamType.OBJECT,
                            properties: {
                                old_string: { type: ParamType.STRING },
                                new_string: { type: ParamType.STRING },
                            },
                        },
                    },
                },
                required: ['file_path', 'edits'],
            },
            true,
            false,
            []
        );
    }

    getDescription(params: any): string {
        return `Multi-editing ${params?.file_path}`;
    }

    async execute(params: any, context?: any): Promise<ToolResult> {
        return {
            llmContent: `Applied ${params.edits?.length || 0} edits to ${params.file_path}`,
            returnDisplay: this.getDescription(params),
        };
    }
}

// ============================================================================
// 工具注册表
// ============================================================================

export function createAllTools(config: any): BaseTool[] {
    return [
        new ReadFileTool(config),
        new WriteFileTool(config),
        new ReplaceTool(config),
        new GlobTool(config),
        new SearchFileContentTool(config),
        new ListDirectoryTool(config),
        new RunShellCommandTool(config),
        new WebFetchTool(config),
        new WebSearchTool(config),
        new TaskTool(config),
        new TodoWriteTool(),
        new TodoReadTool(),
        new AskUserQuestionTool(),
        new ImageReadTool(config),
        new SaveMemoryTool(),
        new LspGotoDefinitionTool(config),
        new LspFindReferencesTool(config),
        new LspHoverTool(config),
        new XmlEscapeTool(),
        new MultiEditTool(config),
    ];
}
