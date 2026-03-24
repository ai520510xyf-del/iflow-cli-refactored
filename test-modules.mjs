/**
 * iFlow CLI Core - 模块验证测试
 * 验证所有重构模块是否可以正常导入和运行
 */

import {
    // AgentRegistry
    AgentRegistry,
    getAgentRegistry,
    AGENT_COLORS,
    AGENT_COLOR_EMOJI,

    // PluginManager
    PluginManager,

    // TaskStatistics
    TaskStatistics,

    // ToolRegistry
    ToolRegistry,
    MCPTool,
    CommandTool,
    MCPClientManager,
    AuthType,
    DiscoveryState,
    ToolCategory,
    ToolPriority,

    // SkillRegistry
    SkillRegistry,
    SkillScanner,
    SkillConfigCache,
    getSkillRegistry,
    resetSkillRegistry,

    // HookManager
    HookManager,
    HookExecutor,
    HookMatcher,
    CommandAnalyzer,
    HookEventType,
    ExecutionType,

    // ConfigManager
    ConfigManager,
    getConfigManager,
    getHomeDir,
    getGlobalIFlowDir,
    IFLOW_DIR,

    // SessionManager
    SessionManager,
    SubAgentSessionManager,
    getSessionManager,

    // Version
    VERSION,
    DESCRIPTION,
} from './dist/index.js';

console.log('='.repeat(60));
console.log('iFlow CLI Core - 模块验证测试');
console.log('='.repeat(60));
console.log(`版本: ${VERSION}`);
console.log(`描述: ${DESCRIPTION}`);
console.log('='.repeat(60));

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        console.log(`✅ ${name}`);
        passed++;
    } catch (error) {
        console.log(`❌ ${name}: ${error.message}`);
        failed++;
    }
}

async function asyncTest(name, fn) {
    try {
        await fn();
        console.log(`✅ ${name}`);
        passed++;
    } catch (error) {
        console.log(`❌ ${name}: ${error.message}`);
        failed++;
    }
}

// ============================================================================
// AgentRegistry Tests
// ============================================================================
console.log('\n--- AgentRegistry ---');

test('AgentRegistry - 创建实例', () => {
    const registry = new AgentRegistry(process.cwd());
    if (!registry) throw new Error('Failed to create AgentRegistry');
});

test('AgentRegistry - 获取内置 Agents', () => {
    const registry = new AgentRegistry(process.cwd());
    const agents = registry.getAllAgents();
    if (agents.length < 3) throw new Error('Should have at least 3 built-in agents');
    const types = agents.map(a => a.agentType);
    if (!types.includes('general-purpose')) throw new Error('Missing general-purpose agent');
    if (!types.includes('plan-agent')) throw new Error('Missing plan-agent');
    if (!types.includes('explore-agent')) throw new Error('Missing explore-agent');
});

test('AgentRegistry - 按 ID 获取 Agent', () => {
    const registry = new AgentRegistry(process.cwd());
    const agent = registry.get('general-purpose');
    if (!agent) throw new Error('Failed to get general-purpose agent');
    if (agent.agentType !== 'general-purpose') throw new Error('Wrong agent type');
});

test('AgentRegistry - 解析工具权限', () => {
    const registry = new AgentRegistry(process.cwd());
    const mockTools = [
        { name: 'read_file', isMcp: false },
        { name: 'write_file', isMcp: false },
    ];
    const permissions = registry.resolveToolPermissions('general-purpose', mockTools);
    if (!permissions || !Array.isArray(permissions)) throw new Error('Failed to resolve permissions');
});

// ============================================================================
// TaskStatistics Tests
// ============================================================================
console.log('\n--- TaskStatistics ---');

test('TaskStatistics - 创建实例', () => {
    const stats = new TaskStatistics();
    if (!stats) throw new Error('Failed to create TaskStatistics');
});

test('TaskStatistics - 初始化任务', () => {
    const stats = new TaskStatistics();
    stats.initializeTask('task-1', 'agent-1', 'general-purpose');
    const taskStats = stats.getTaskStats('task-1');
    if (!taskStats) throw new Error('Failed to initialize task');
    if (taskStats.agentId !== 'agent-1') throw new Error('Wrong agentId');
});

await asyncTest('TaskStatistics - 记录工具调用', async () => {
    const stats = new TaskStatistics();
    stats.initializeTask('task-2', 'agent-2', 'general-purpose');
    stats.recordToolCall('task-2', 'read_file', true, 100);
    // Wait for async update
    await new Promise(r => setTimeout(r, 10));
    const taskStats = stats.getTaskStats('task-2');
    if (taskStats.totalToolCalls !== 1) throw new Error(`Tool call not recorded: ${taskStats.totalToolCalls}`);
    if (taskStats.successfulToolCalls !== 1) throw new Error('Successful count wrong');
});

test('TaskStatistics - 记录 Token 使用', () => {
    const stats = new TaskStatistics();
    stats.initializeTask('task-3', 'agent-3', 'general-purpose');
    stats.recordTokenUsage('task-3', 1000, 500);
    const taskStats = stats.getTaskStats('task-3');
    if (taskStats.inputTokens !== 1000) throw new Error(`Input tokens wrong: ${taskStats.inputTokens}`);
    if (taskStats.outputTokens !== 500) throw new Error('Output tokens wrong');
    if (taskStats.totalTokens !== 1500) throw new Error('Total tokens wrong');
});

// ============================================================================
// ToolRegistry Tests
// ============================================================================
console.log('\n--- ToolRegistry ---');

test('ToolRegistry - 创建实例', () => {
    const config = {
        getMcpServers: () => ({}),
        getMcpServerCommand: () => undefined,
        getToolDiscoveryCommand: () => undefined,
        getToolCallCommand: () => undefined,
        getDebugMode: () => false,
        getWorkspaceContext: () => null,
        getPromptRegistry: () => null,
        getAuthType: () => AuthType.IFLOW_SERVICE,
        isIFlowService: () => true,
        isAoneService: () => false,
        getSearchApiKey: () => undefined,
    };
    const registry = new ToolRegistry(config);
    if (!registry) throw new Error('Failed to create ToolRegistry');
});

test('ToolRegistry - 注册工具', () => {
    const config = {
        getMcpServers: () => ({}),
        getMcpServerCommand: () => undefined,
        getToolDiscoveryCommand: () => undefined,
        getToolCallCommand: () => undefined,
        getDebugMode: () => false,
        getWorkspaceContext: () => null,
        getPromptRegistry: () => null,
        getAuthType: () => AuthType.IFLOW_SERVICE,
        isIFlowService: () => true,
        isAoneService: () => false,
        getSearchApiKey: () => undefined,
    };
    const registry = new ToolRegistry(config);
    
    class TestTool {
        name = 'test_tool';
        displayName = 'Test Tool';
        description = 'A test tool';
        category = ToolCategory.OTHER;
        priority = ToolPriority.MEDIUM;
        aliases = [];
        isBuiltIn = false;
        isMCP = false;
        get schema() { return { name: this.name, description: this.description }; }
        getDescription() { return this.displayName; }
        async execute() { return { llmContent: 'ok', returnDisplay: 'ok' }; }
        async shouldConfirmExecute() { return false; }
    }
    
    registry.registerTool(new TestTool());
    if (!registry.hasTool('test_tool')) throw new Error('Tool not registered');
});

// ============================================================================
// SkillRegistry Tests
// ============================================================================
console.log('\n--- SkillRegistry ---');

test('SkillRegistry - 创建实例', () => {
    const registry = new SkillRegistry();
    if (!registry) throw new Error('Failed to create SkillRegistry');
});

test('SkillRegistry - 注册技能', () => {
    const registry = new SkillRegistry();
    registry.register({
        name: 'test-skill',
        description: 'A test skill',
        content: '# Test Skill',
        location: 'global',
        filePath: '/test/skill/SKILL.md',
        baseDirectory: '/test/skill',
    });
    if (registry.size !== 1) throw new Error('Skill not registered');
    if (!registry.has('test-skill')) throw new Error('has() returned false');
});

test('SkillRegistry - 获取技能', () => {
    const registry = new SkillRegistry();
    registry.register({
        name: 'test-skill-2',
        description: 'Another test skill',
        content: '# Test Skill 2',
        location: 'project',
        filePath: '/test/skill2/SKILL.md',
        baseDirectory: '/test/skill2',
    });
    const skill = registry.get('test-skill-2');
    if (!skill) throw new Error('Failed to get skill');
    if (skill.description !== 'Another test skill') throw new Error('Wrong description');
});

// ============================================================================
// HookManager Tests
// ============================================================================
console.log('\n--- HookManager ---');

test('HookManager - 创建实例', () => {
    const manager = new HookManager();
    if (!manager) throw new Error('Failed to create HookManager');
});

test('HookManager - 验证配置', () => {
    const manager = new HookManager();
    const errors = manager.validateConfigs();
    // 空配置应该没有错误
    if (errors.length !== 0) throw new Error('Empty config should have no errors');
});

test('HookManager - 加载配置', () => {
    const manager = new HookManager();
    manager.loadConfigs({
        [HookEventType.PreToolUse]: [
            {
                matcher: 'read_file',
                hooks: [{ type: 'command', command: 'echo test' }],
            },
        ],
    });
    const configs = manager.getConfigs(HookEventType.PreToolUse);
    if (configs.length !== 1) throw new Error('Config not loaded');
});

test('HookMatcher - 匹配测试', () => {
    if (!HookMatcher.matches('read_file', 'read_file')) throw new Error('Exact match failed');
    if (!HookMatcher.matches('read_file', '*')) throw new Error('Wildcard match failed');
    if (!HookMatcher.matches('read_file', 'read_*')) throw new Error('Pattern match failed');
    if (HookMatcher.matches('read_file', 'write_file')) throw new Error('Should not match');
});

test('CommandAnalyzer - 分析命令', () => {
    const analyzed = CommandAnalyzer.analyzeCommand('echo hello');
    if (!analyzed) throw new Error('Failed to analyze command');
    if (!analyzed.executable) throw new Error('Missing executable');
});

// ============================================================================
// ConfigManager Tests
// ============================================================================
console.log('\n--- ConfigManager ---');

test('ConfigManager - 创建实例', () => {
    const manager = new ConfigManager(process.cwd());
    if (!manager) throw new Error('Failed to create ConfigManager');
});

test('ConfigManager - 获取全局目录', () => {
    const globalDir = getGlobalIFlowDir();
    if (!globalDir) throw new Error('Failed to get global dir');
    if (!globalDir.includes('.iflow')) throw new Error('Global dir should contain .iflow');
});

test('ConfigManager - 获取配置路径', () => {
    const manager = new ConfigManager(process.cwd());
    const paths = manager.getConfigPaths();
    if (!paths.globalDir) throw new Error('Missing globalDir');
    if (!paths.projectDir) throw new Error('Missing projectDir');
});

// ============================================================================
// SessionManager Tests
// ============================================================================
console.log('\n--- SessionManager ---');

test('SessionManager - 创建实例', () => {
    const manager = new SessionManager();
    if (!manager) throw new Error('Failed to create SessionManager');
});

await asyncTest('SessionManager - 开始会话', async () => {
    const manager = new SessionManager();
    const session = await manager.startSession('test-session', 'test-user');
    if (!session) throw new Error('Failed to start session');
    if (session.sessionId !== 'test-session') throw new Error('Wrong sessionId');
    if (!manager.hasActiveSession()) throw new Error('Should have active session');
});

await asyncTest('SessionManager - 获取当前会话', async () => {
    const manager = new SessionManager();
    await manager.startSession('test-session-2');
    const current = manager.getCurrentSession();
    if (!current) throw new Error('No current session');
    if (current.sessionId !== 'test-session-2') throw new Error('Wrong session');
});

await asyncTest('SessionManager - 结束会话', async () => {
    const manager = new SessionManager();
    await manager.startSession('test-session-3');
    await manager.endSession();
    if (manager.hasActiveSession()) throw new Error('Session should be ended');
});

await asyncTest('SessionManager - 记录工具调用', async () => {
    const manager = new SessionManager();
    await manager.startSession('test-session-4');
    manager.recordToolCall('read_file', true);
    const stats = manager.getStats();
    if (stats.toolCalls !== 1) throw new Error('Tool call not recorded');
});

await asyncTest('SessionManager - 记录 Token 使用', async () => {
    const manager = new SessionManager();
    await manager.startSession('test-session-5');
    manager.recordTokenUsage(100, 50);
    const stats = manager.getStats();
    if (stats.tokens !== 150) throw new Error('Tokens not recorded');
});

// ============================================================================
// Summary
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`测试结果: ${passed} 通过, ${failed} 失败`);
console.log('='.repeat(60));

if (failed > 0) {
    process.exit(1);
}
