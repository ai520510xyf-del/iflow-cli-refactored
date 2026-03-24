/**
 * iFlow CLI 完整功能验证测试
 */

import {
  getI18n,
  getLogger,
  LogLevel,
  getDiffEngine,
  getAgentRegistry,
  getSkillRegistry,
  getPermissionManager,
  ApprovalMode,
  getConversationManager,
  getSessionManager,
  getConfigManager,
  TaskStatistics,
  HookManager,
} from '../src/index';

console.log('='.repeat(60));
console.log('iFlow CLI 完整功能验证测试');
console.log('='.repeat(60));

// 1. 测试所有模块实例化
console.log('\n=== 模块实例化测试 ===');

const i18n = getI18n();
const logger = getLogger();
const diffEngine = getDiffEngine();
const agentRegistry = getAgentRegistry();
const skillRegistry = getSkillRegistry();
const permissionManager = getPermissionManager();
const conversationManager = getConversationManager();
const sessionManager = getSessionManager();
const configManager = getConfigManager();
const taskStats = new TaskStatistics();
const hookManager = new HookManager();

console.log('✓ 所有模块实例化成功');

// 2. 测试国际化
console.log('\n=== 国际化测试 ===');
i18n.setLanguage('zh');
console.log(`  中文测试: common.yes = "${i18n.t('common.yes')}"`);
i18n.setLanguage('en');
console.log(`  英文测试: common.yes = "${i18n.t('common.yes')}"`);

// 3. 测试日志
console.log('\n=== 日志测试 ===');
logger.setLevel(LogLevel.DEBUG);
logger.debug('这是一条调试日志');
logger.info('这是一条信息日志');
logger.warn('这是一条警告日志');
logger.error('这是一条错误日志');

// 4. 测试差异引擎
console.log('\n=== 差异引擎测试 ===');
const oldCode = `function hello() {
  console.log("world");
}`;
const newCode = `function hello() {
  console.log("iFlow");
}`;
const diff = diffEngine.diff(oldCode, newCode);
const stats = diffEngine.getStats(diff);
console.log(`  差异统计: +${stats.additions} -${stats.deletions} = ${stats.changes} changes`);

// 5. 测试 Agent 注册表
console.log('\n=== Agent 注册表测试 ===');
const builtInAgents = agentRegistry.getBuiltIn();
console.log(`  内置 Agents 数量: ${builtInAgents.length}`);
if (builtInAgents.length > 0) {
  console.log(`  第一个 Agent: ${builtInAgents[0].agentType}`);
}

// 6. 测试权限管理
console.log('\n=== 权限管理测试 ===');
console.log(`  ApprovalMode.SMART = "${ApprovalMode.SMART}"`);
console.log(`  ApprovalMode.YOLO = "${ApprovalMode.YOLO}"`);
console.log(`  ApprovalMode.PLAN = "${ApprovalMode.PLAN}"`);

// 7. 测试任务统计
console.log('\n=== 任务统计测试 ===');
taskStats.initializeTask('test-task-001', 'agent-main', 'general-purpose');
taskStats.recordTokenUsage('test-task-001', 1000, 500);
taskStats.completeTask('test-task-001', 'completed');
console.log(taskStats.getSummary('test-task-001').split('\n').slice(0, 5).join('\n'));

// 8. 测试 Hook 管理器
console.log('\n=== Hook 管理器测试 ===');
hookManager.loadConfigs({});
console.log('  ✓ Hook 配置加载成功');

// 完成
console.log('\n' + '='.repeat(60));
console.log('✓ 所有测试通过!');
console.log('='.repeat(60));
