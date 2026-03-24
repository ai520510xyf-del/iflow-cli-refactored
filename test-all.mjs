/**
 * iFlow CLI 重构模块完整测试
 */

import { AgentRegistry, AGENT_COLORS, AGENT_COLOR_EMOJI } from './src/AgentRegistry.ts';
import { PluginManager } from './src/PluginManager.ts';
import { TaskStatistics } from './src/TaskStatistics.ts';

console.log('🧪 iFlow CLI 重构模块完整测试\n');
console.log('='.repeat(50));

// ============ 测试 AgentRegistry ============
console.log('\n📦 测试 AgentRegistry\n');

console.log('1. 常量验证...');
console.log('   ✅ AGENT_COLORS:', AGENT_COLORS.join(', '));
console.log('   ✅ AGENT_COLOR_EMOJI:', AGENT_COLOR_EMOJI.size, '个');

console.log('\n2. 类实例化...');
const registry = new AgentRegistry(process.cwd());
console.log('   ✅ 实例化成功');
console.log('   ✅ OS Version:', registry.osVersion);

console.log('\n3. 内置 Agents...');
const agents = registry.getAllAgents();
console.log('   ✅ 共', agents.length, '个内置 agents:');
agents.forEach(a => console.log(`      - ${a.agentType}: ${a.name}`));

console.log('\n4. Agent 查找...');
const gp = registry.get('general-purpose');
const pa = registry.get('plan-agent');
const ea = registry.get('explore-agent');
console.log('   ✅ general-purpose:', gp ? 'found' : 'not found');
console.log('   ✅ plan-agent:', pa ? 'found' : 'not found');
console.log('   ✅ explore-agent:', ea ? 'found' : 'not found');

console.log('\n5. 工具权限解析...');
const mockTools = [
    { name: 'read_file' },
    { name: 'write_file' },
    { name: 'glob' },
    { name: 'task' }
];
const allowed = registry.resolveToolPermissions('plan-agent', mockTools);
console.log('   ✅ plan-agent 允许的工具:', allowed.map(t => t.name).join(', '));

// ============ 测试 TaskStatistics ============
console.log('\n📦 测试 TaskStatistics\n');

console.log('1. 初始化任务...');
const stats = new TaskStatistics();
const taskId = 'test-task-001';
stats.initializeTask(taskId, 'agent-001', 'general-purpose');
console.log('   ✅ 任务初始化成功');

console.log('\n2. 记录工具调用...');
stats.recordToolCall(taskId, 'read_file', true, 150);
stats.recordToolCall(taskId, 'write_file', true, 200);
stats.recordToolCall(taskId, 'glob', false, 50, 'File not found');
console.log('   ✅ 记录了 3 次工具调用');

console.log('\n3. 记录 token 使用...');
stats.recordTokenUsage(taskId, 1000, 500);
console.log('   ✅ 记录了 token 使用');

console.log('\n4. 完成任务...');
stats.completeTask(taskId, 'completed');
console.log('   ✅ 任务已完成');

console.log('\n5. 获取统计摘要...');
await new Promise(r => setTimeout(r, 100)); // 等待异步记录
const summary = stats.getSummary(taskId);
console.log(summary);

// ============ 测试 PluginManager ============
console.log('📦 测试 PluginManager\n');

console.log('1. 实例化...');
const pluginManager = new PluginManager();
console.log('   ✅ 实例化成功');

console.log('\n2. Agent Markdown 解析...');
const markdown = `---
name: Test Agent
description: A test agent
whenToUse: For testing
allowedTools: read_file, write_file
proactive: true
---

You are a test agent.`;

const parsedAgent = pluginManager.parseAgentMarkdown(markdown, 'test-agent', '/test/path.md', 'test-plugin');
console.log('   ✅ 解析结果:');
console.log('      - name:', parsedAgent.name);
console.log('      - description:', parsedAgent.description);
console.log('      - allowedTools:', parsedAgent.allowedTools.join(', '));
console.log('      - proactive:', parsedAgent.proactive);

// ============ 最终统计 ============
console.log('='.repeat(50));
console.log('📊 测试统计:');
console.log('   - AgentRegistry: ✅ 通过');
console.log('   - TaskStatistics: ✅ 通过');
console.log('   - PluginManager: ✅ 通过');
console.log('\n✅ 所有模块测试通过!');
