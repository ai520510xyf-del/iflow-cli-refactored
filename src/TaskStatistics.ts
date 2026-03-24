/**
 * iFlow CLI - TaskStatistics 模块
 * 从 bundle 重构的可运行版本
 */

// ============ 类型定义 ============

export interface TaskStats {
    taskId: string;
    agentId: string;
    agentType: string;
    startTime: number;
    totalDuration: number;
    successRate: number;
    totalToolCalls: number;
    successfulToolCalls: number;
    failedToolCalls: number;
    toolStatistics: Map<string, ToolStatistics>;
    status: 'running' | 'completed' | 'failed';
    totalTokens: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCost: number;
}

export interface ToolStatistics {
    toolName: string;
    successCount: number;
    failureCount: number;
    totalDuration: number;
    averageDuration: number;
    errors: string[];
}

// ============ TaskStatistics 类 ============

export class TaskStatistics {
    private taskStats: Map<string, TaskStats> = new Map();

    initializeTask(taskId: string, agentId: string, agentType: string): void {
        try {
            this.taskStats.set(taskId, {
                taskId,
                agentId,
                agentType,
                startTime: Date.now(),
                totalDuration: 0,
                successRate: 0,
                totalToolCalls: 0,
                successfulToolCalls: 0,
                failedToolCalls: 0,
                toolStatistics: new Map(),
                status: 'running',
                totalTokens: 0,
                inputTokens: 0,
                outputTokens: 0,
                estimatedCost: 0
            });
        } catch (error) {
            console.warn('[TaskStatistics] Failed to initialize task stats:', error);
        }
    }

    recordToolCall(
        taskId: string,
        toolName: string,
        success: boolean,
        duration: number,
        error?: string
    ): void {
        setTimeout(() => {
            try {
                const stats = this.taskStats.get(taskId);
                if (!stats) return;

                stats.totalToolCalls++;
                if (success) {
                    stats.successfulToolCalls++;
                } else {
                    stats.failedToolCalls++;
                }
                stats.successRate = (stats.successfulToolCalls / stats.totalToolCalls) * 100;

                let toolStats = stats.toolStatistics.get(toolName);
                if (!toolStats) {
                    toolStats = {
                        toolName,
                        successCount: 0,
                        failureCount: 0,
                        totalDuration: 0,
                        averageDuration: 0,
                        errors: []
                    };
                    stats.toolStatistics.set(toolName, toolStats);
                }

                if (success) {
                    toolStats.successCount++;
                } else {
                    toolStats.failureCount++;
                    if (error) {
                        toolStats.errors.push(error);
                    }
                }

                toolStats.totalDuration += duration;
                const totalCalls = toolStats.successCount + toolStats.failureCount;
                toolStats.averageDuration = toolStats.totalDuration / totalCalls;
            } catch (err) {
                console.warn('[TaskStatistics] Failed to record tool call:', err);
            }
        }, 0);
    }

    recordTokenUsage(taskId: string, inputTokens: number, outputTokens: number): void {
        try {
            const stats = this.taskStats.get(taskId);
            if (!stats) return;

            stats.inputTokens += inputTokens;
            stats.outputTokens += outputTokens;
            stats.totalTokens = stats.inputTokens + stats.outputTokens;
        } catch (error) {
            console.warn('[TaskStatistics] Failed to record token usage:', error);
        }
    }

    completeTask(taskId: string, status: 'completed' | 'failed' = 'completed'): void {
        try {
            const stats = this.taskStats.get(taskId);
            if (!stats) return;

            stats.status = status;
            stats.totalDuration = Date.now() - stats.startTime;
        } catch (error) {
            console.warn('[TaskStatistics] Failed to complete task:', error);
        }
    }

    getTaskStats(taskId: string): TaskStats | undefined {
        return this.taskStats.get(taskId);
    }

    getAllTaskStats(): TaskStats[] {
        return Array.from(this.taskStats.values());
    }

    getToolStats(taskId: string, toolName: string): ToolStatistics | undefined {
        const stats = this.taskStats.get(taskId);
        return stats?.toolStatistics.get(toolName);
    }

    clearTask(taskId: string): boolean {
        return this.taskStats.delete(taskId);
    }

    clearAll(): void {
        this.taskStats.clear();
    }

    getSummary(taskId: string): string {
        const stats = this.taskStats.get(taskId);
        if (!stats) return 'Task not found';

        const duration = (stats.totalDuration / 1000).toFixed(2);
        const successRate = stats.successRate.toFixed(1);

        let summary = `Task ${taskId}\n`;
        summary += `  Agent: ${stats.agentType} (${stats.agentId})\n`;
        summary += `  Status: ${stats.status}\n`;
        summary += `  Duration: ${duration}s\n`;
        summary += `  Success Rate: ${successRate}%\n`;
        summary += `  Tool Calls: ${stats.totalToolCalls} (${stats.successfulToolCalls} success, ${stats.failedToolCalls} failed)\n`;
        summary += `  Tokens: ${stats.totalTokens} (in: ${stats.inputTokens}, out: ${stats.outputTokens})\n`;

        if (stats.toolStatistics.size > 0) {
            summary += `  Tools:\n`;
            for (const [name, tool] of stats.toolStatistics) {
                summary += `    - ${name}: ${tool.successCount}/${tool.successCount + tool.failureCount} (${tool.averageDuration.toFixed(0)}ms avg)\n`;
            }
        }

        return summary;
    }
}

export default TaskStatistics;
