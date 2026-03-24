/**
 * 测试 AgentRegistry 模块
 */

// 模拟 ES 模块导入
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { path, fs, os } = require('./src/AgentRegistry.ts');

// 简单测试
console.log('🧪 测试 AgentRegistry 模块\n');

// 测试1: 基本导入
console.log('1. 测试模块导入...');
try {
    const { AgentRegistry, AGENT_COLORS, AGENT_COLOR_EMOJI } = await import('./src/AgentRegistry.ts');
    console.log('   ✅ 模块导入成功');
    console.log('   - AGENT_COLORS:', AGENT_COLORS);
    console.log('   - AGENT_COLOR_EMOJI size:', AGENT_COLOR_EMOJI.size);
} catch (e) {
    console.log('   ❌ 模块导入失败:', e.message);
}

// 测试2: 类实例化
console.log('\n2. 测试类实例化...');
try {
    const registry = new AgentRegistry(process.cwd());
    console.log('   ✅ 实例化成功');
    console.log('   - OS Version:', registry.osVersion);
} catch (e) {
    console.log('   ❌ 实例化失败:', e.message);
}

// 测试3: 获取内置 Agents
console.log('\n3. 测试获取内置 Agents...');
try {
    const registry = new AgentRegistry(process.cwd());
    const agents = registry.getAllAgents();
    console.log('   ✅ 获取成功, 共', agents.length, '个 agents');
    agents.forEach(a => console.log('   -', a.agentType, ':', a.name));
} catch (e) {
    console.log('   ❌ 获取失败:', e.message);
}

// 测试4: Agent 查找
console.log('\n4. 测试 Agent 查找...');
try {
    const registry = new AgentRegistry(process.cwd());
    const agent = registry.get('general-purpose');
    if (agent) {
        console.log('   ✅ 找到 general-purpose agent');
        console.log('   - allowedTools:', agent.allowedTools);
    } else {
        console.log('   ❌ 未找到 agent');
    }
} catch (e) {
    console.log('   ❌ 查找失败:', e.message);
}

console.log('\n✅ 测试完成!');
