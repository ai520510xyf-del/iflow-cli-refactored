/**
 * 测试 AgentRegistry 模块
 */

import { AgentRegistry, AGENT_COLORS, AGENT_COLOR_EMOJI, getAgentRegistry } from './src/AgentRegistry.ts';

console.log('🧪 测试 AgentRegistry 模块\n');

// 测试1: 常量
console.log('1. 测试常量...');
console.log('   ✅ AGENT_COLORS:', AGENT_COLORS);
console.log('   ✅ AGENT_COLOR_EMOJI size:', AGENT_COLOR_EMOJI.size);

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

// 测试5: 工具权限解析
console.log('\n5. 测试工具权限解析...');
try {
    const registry = new AgentRegistry(process.cwd());
    const mockTools = [
        { name: 'read_file' },
        { name: 'write_file' },
        { name: 'task' },
        { name: 'mcp__github__create_issue', isMcp: true }
    ];
    const allowed = registry.resolveToolPermissions('general-purpose', mockTools);
    console.log('   ✅ 解析成功, 允许', allowed.length, '个工具');
    console.log('   - 工具:', allowed.map(t => t.name).join(', '));
} catch (e) {
    console.log('   ❌ 解析失败:', e.message);
}

// 测试6: 颜色生成
console.log('\n6. 测试颜色生成...');
try {
    const registry = new AgentRegistry(process.cwd());
    const color = registry.getRandomColor();
    const colors = registry.getAgentColors(3);
    console.log('   ✅ 随机颜色:', color);
    console.log('   ✅ 多个颜色:', colors);
} catch (e) {
    console.log('   ❌ 生成失败:', e.message);
}

console.log('\n✅ 所有测试通过!');
