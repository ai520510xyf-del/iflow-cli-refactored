/**
 * iFlow CLI 基础功能测试
 */

import { 
  getI18n, t, 
  getLogger, LogLevel,
  getDiffEngine,
  getAgentRegistry,
  getSkillRegistry,
  getPermissionManager, ApprovalMode,
  getConversationManager,
  getSessionManager,
  getConfigManager,
  TaskStatistics,
  getToolRegistry,
  HookManager,
} from '../src/index';

console.log('='.repeat(60));
console.log('iFlow CLI 功能验证测试');
console.log('='.repeat(60));

let passed = 0;
let failed = 0;

function test(name: string, fn: () => boolean) {
  try {
    if (fn()) {
      console.log(`✓ ${name}`);
      passed++;
    } else {
      console.log(`✗ ${name} - 断言失败`);
      failed++;
    }
  } catch (e: any) {
    console.log(`✗ ${name} - 错误: ${e.message}`);
    failed++;
  }
}

// ============================================================================
// I18n 测试
// ============================================================================
console.log('\n--- I18n 国际化 ---');

test('I18n 实例创建', () => {
  const i18n = getI18n();
  return i18n !== null;
});

test('I18n 默认语言', () => {
  const i18n = getI18n();
  return i18n.getLanguage() === 'en';
});

test('I18n 设置语言', () => {
  const i18n = getI18n();
  i18n.setLanguage('zh');
  return i18n.getLanguage() === 'zh';
});

test('I18n 翻译功能', () => {
  const i18n = getI18n();
  i18n.setLanguage('zh');
  const msg = i18n.t('common.yes');
  return msg === '是';
});

test('I18n 全局 t() 函数', () => {
  const msg = t('common.no');
  return msg !== undefined;
});

// ============================================================================
// Logger 测试
// ============================================================================
console.log('\n--- Logger 日志 ---');

test('Logger 实例创建', () => {
  const logger = getLogger();
  return logger !== null;
});

test('Logger 设置级别', () => {
  const logger = getLogger();
  logger.setLevel(LogLevel.DEBUG);
  return logger.getLevel() === LogLevel.DEBUG;
});

test('Logger 子日志器', () => {
  const logger = getLogger();
  const child = logger.child('test');
  return child !== null;
});

// ============================================================================
// DiffEngine 测试
// ============================================================================
console.log('\n--- DiffEngine 差异引擎 ---');

test('DiffEngine 实例创建', () => {
  const diff = getDiffEngine();
  return diff !== null;
});

test('DiffEngine 计算差异', () => {
  const diff = getDiffEngine();
  const result = diff.diff('hello\nworld', 'hello\niFlow');
  return result.length > 0;
});

test('DiffEngine 统计', () => {
  const diff = getDiffEngine();
  const result = diff.diff('a\nb\nc', 'a\nx\nc');
  const stats = diff.getStats(result);
  return stats.changes === 2;
});

test('DiffEngine 统一格式', () => {
  const diff = getDiffEngine();
  const unified = diff.formatUnifiedDiff('test.txt', 'old', 'new');
  return unified.includes('---') && unified.includes('+++');
});

// ============================================================================
// AgentRegistry 测试
// ============================================================================
console.log('\n--- AgentRegistry ---');

test('AgentRegistry 实例创建', () => {
  const registry = getAgentRegistry();
  return registry !== null;
});

test('AgentRegistry 获取内置 Agents', () => {
  const registry = getAgentRegistry();
  const agents = registry.getBuiltIn();
  return agents.length > 0;
});

// ============================================================================
// SkillRegistry 测试
// ============================================================================
console.log('\n--- SkillRegistry ---');

test('SkillRegistry 实例创建', () => {
  const registry = getSkillRegistry();
  return registry !== null;
});

// ============================================================================
// PermissionManager 测试
// ============================================================================
console.log('\n--- PermissionManager ---');

test('PermissionManager 实例创建', () => {
  const pm = getPermissionManager();
  return pm !== null;
});

test('ApprovalMode 枚举', () => {
  return ApprovalMode.SMART === 'smart' && 
         ApprovalMode.YOLO === 'yolo' &&
         ApprovalMode.PLAN === 'plan';
});

// ============================================================================
// ConversationManager 测试
// ============================================================================
console.log('\n--- ConversationManager ---');

test('ConversationManager 实例创建', () => {
  const cm = getConversationManager();
  return cm !== null;
});

// ============================================================================
// SessionManager 测试
// ============================================================================
console.log('\n--- SessionManager ---');

test('SessionManager 实例创建', () => {
  const sm = getSessionManager();
  return sm !== null;
});

// ============================================================================
// TaskStatistics 测试
// ============================================================================
console.log('\n--- TaskStatistics ---');

test('TaskStatistics 实例创建', () => {
  const stats = new TaskStatistics();
  return stats !== null;
});

test('TaskStatistics 初始化任务', () => {
  const stats = new TaskStatistics();
  stats.initializeTask('test-task', 'agent-1', 'general-purpose');
  const taskStats = stats.getTaskStats('test-task');
  return taskStats !== undefined && taskStats.status === 'running';
});

test('TaskStatistics 完成任务', () => {
  const stats = new TaskStatistics();
  stats.initializeTask('test-task-2', 'agent-1', 'general-purpose');
  stats.completeTask('test-task-2', 'completed');
  const taskStats = stats.getTaskStats('test-task-2');
  return taskStats !== undefined && taskStats.status === 'completed';
});

// ============================================================================
// ToolRegistry 测试
// ============================================================================
console.log('\n--- ToolRegistry ---');

test('ToolRegistry 类可用', () => {
  // ToolRegistry 需要 ToolConfig，这里只验证类存在
  try {
    const ToolRegistryClass = require('../src/ToolRegistry').ToolRegistry;
    return typeof ToolRegistryClass === 'function';
  } catch {
    return false;
  }
});

// ============================================================================
// HookManager 测试
// ============================================================================
console.log('\n--- HookManager ---');

test('HookManager 实例创建', () => {
  const hooks = new HookManager();
  return hooks !== null;
});

test('HookManager 加载配置', () => {
  const hooks = new HookManager();
  hooks.loadConfigs({});
  return true; // 加载空配置应该成功
});

// ============================================================================
// ConfigManager 测试
// ============================================================================
console.log('\n--- ConfigManager ---');

test('ConfigManager 实例创建', () => {
  const config = getConfigManager();
  return config !== null;
});

// ============================================================================
// 结果汇总
// ============================================================================
console.log('\n' + '='.repeat(60));
console.log(`测试结果: ${passed} 通过, ${failed} 失败`);
console.log('='.repeat(60));

if (failed > 0) {
  process.exit(1);
}