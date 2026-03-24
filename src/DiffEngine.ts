/**
 * iFlow CLI - DiffEngine 差异引擎模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 类型定义
// ============================================================================

export interface DiffLine {
    type: 'add' | 'remove' | 'unchanged';
    content: string;
    oldLineNumber?: number;
    newLineNumber?: number;
}

export interface DiffHunk {
    oldStart: number;
    oldLines: number;
    newStart: number;
    newLines: number;
    lines: DiffLine[];
}

export interface FileDiff {
    oldPath: string;
    newPath: string;
    hunks: DiffHunk[];
    oldContent: string;
    newContent: string;
}

// ============================================================================
// DiffEngine 类
// ============================================================================

export class DiffEngine {
    /**
     * 计算两个字符串的差异
     */
    diff(oldContent: string, newContent: string): DiffLine[] {
        const oldLines = oldContent.split('\n');
        const newLines = newContent.split('\n');
        
        const diff: DiffLine[] = [];
        const lcs = this.longestCommonSubsequence(oldLines, newLines);
        
        let oldIndex = 0;
        let newIndex = 0;
        let lcsIndex = 0;
        
        while (oldIndex < oldLines.length || newIndex < newLines.length) {
            if (lcsIndex < lcs.length && 
                oldIndex < oldLines.length && 
                oldLines[oldIndex] === lcs[lcsIndex]) {
                // 未更改的行
                diff.push({
                    type: 'unchanged',
                    content: oldLines[oldIndex],
                    oldLineNumber: oldIndex + 1,
                    newLineNumber: newIndex + 1,
                });
                oldIndex++;
                newIndex++;
                lcsIndex++;
            } else if (oldIndex < oldLines.length && 
                       (lcsIndex >= lcs.length || oldLines[oldIndex] !== lcs[lcsIndex])) {
                // 删除的行
                diff.push({
                    type: 'remove',
                    content: oldLines[oldIndex],
                    oldLineNumber: oldIndex + 1,
                });
                oldIndex++;
            } else if (newIndex < newLines.length && 
                       (lcsIndex >= lcs.length || newLines[newIndex] !== lcs[lcsIndex])) {
                // 添加的行
                diff.push({
                    type: 'add',
                    content: newLines[newIndex],
                    newLineNumber: newIndex + 1,
                });
                newIndex++;
            }
        }
        
        return diff;
    }

    /**
     * 计算最长公共子序列
     */
    private longestCommonSubsequence(arr1: string[], arr2: string[]): string[] {
        const m = arr1.length;
        const n = arr2.length;
        const dp: number[][] = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
        
        for (let i = 1; i <= m; i++) {
            for (let j = 1; j <= n; j++) {
                if (arr1[i - 1] === arr2[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1] + 1;
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
                }
            }
        }
        
        // 回溯获取 LCS
        const lcs: string[] = [];
        let i = m, j = n;
        while (i > 0 && j > 0) {
            if (arr1[i - 1] === arr2[j - 1]) {
                lcs.unshift(arr1[i - 1]);
                i--;
                j--;
            } else if (dp[i - 1][j] > dp[i][j - 1]) {
                i--;
            } else {
                j--;
            }
        }
        
        return lcs;
    }

    /**
     * 将差异转换为 hunks
     */
    toHunks(diff: DiffLine[], contextLines: number = 3): DiffHunk[] {
        const hunks: DiffHunk[] = [];
        let currentHunk: DiffHunk | null = null;
        
        for (let i = 0; i < diff.length; i++) {
            const line = diff[i];
            const isInChange = line.type !== 'unchanged';
            
            if (isInChange && !currentHunk) {
                // 开始新的 hunk
                const startContext = Math.max(0, i - contextLines);
                const preLines = diff.slice(startContext, i);
                
                currentHunk = {
                    oldStart: this.getOldLineNumber(preLines[0]) || 1,
                    oldLines: 0,
                    newStart: this.getNewLineNumber(preLines[0]) || 1,
                    newLines: 0,
                    lines: [...preLines],
                };
            }
            
            if (currentHunk) {
                currentHunk.lines.push(line);
                
                if (line.type === 'remove') {
                    currentHunk.oldLines++;
                } else if (line.type === 'add') {
                    currentHunk.newLines++;
                } else {
                    currentHunk.oldLines++;
                    currentHunk.newLines++;
                }
                
                // 检查是否应该结束当前 hunk
                if (!isInChange) {
                    const lookAhead = diff.slice(i + 1, i + 1 + contextLines);
                    const hasMoreChanges = lookAhead.some(l => l.type !== 'unchanged');
                    
                    if (!hasMoreChanges) {
                        // 添加后置上下文
                        currentHunk.lines.push(...lookAhead);
                        currentHunk.oldLines += lookAhead.filter(l => l.type === 'unchanged').length;
                        currentHunk.newLines += lookAhead.filter(l => l.type === 'unchanged').length;
                        i += lookAhead.length;
                        
                        hunks.push(currentHunk);
                        currentHunk = null;
                    }
                }
            }
        }
        
        // 添加最后一个 hunk
        if (currentHunk) {
            hunks.push(currentHunk);
        }
        
        return hunks;
    }

    private getOldLineNumber(line: DiffLine | undefined): number | undefined {
        return line?.oldLineNumber;
    }

    private getNewLineNumber(line: DiffLine | undefined): number | undefined {
        return line?.newLineNumber;
    }

    /**
     * 生成统一差异格式 (unified diff)
     */
    formatUnifiedDiff(filePath: string, oldContent: string, newContent: string): string {
        const diff = this.diff(oldContent, newContent);
        const hunks = this.toHunks(diff);
        
        let output = `--- a/${filePath}\n`;
        output += `+++ b/${filePath}\n`;
        
        for (const hunk of hunks) {
            output += `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n`;
            
            for (const line of hunk.lines) {
                switch (line.type) {
                    case 'add':
                        output += `+${line.content}\n`;
                        break;
                    case 'remove':
                        output += `-${line.content}\n`;
                        break;
                    default:
                        output += ` ${line.content}\n`;
                }
            }
        }
        
        return output;
    }

    /**
     * 创建 FileDiff 对象
     */
    createFileDiff(filePath: string, oldContent: string, newContent: string): FileDiff {
        const diff = this.diff(oldContent, newContent);
        const hunks = this.toHunks(diff);
        
        return {
            oldPath: `a/${filePath}`,
            newPath: `b/${filePath}`,
            hunks,
            oldContent,
            newContent,
        };
    }

    /**
     * 应用补丁
     */
    applyPatch(content: string, patch: string): string {
        const lines = content.split('\n');
        const patchLines = patch.split('\n');
        
        let i = 0;
        while (i < patchLines.length) {
            const line = patchLines[i];
            
            // 查找 hunk 头
            if (line.startsWith('@@')) {
                const match = line.match(/@@ -(\d+),(\d+) \+(\d+),(\d+) @@/);
                if (match) {
                    const newStart = parseInt(match[3], 10);
                    let lineIndex = newStart - 1;
                    
                    i++;
                    while (i < patchLines.length && !patchLines[i].startsWith('@@')) {
                        const patchLine = patchLines[i];
                        if (patchLine.startsWith('+')) {
                            // 添加行
                            lines.splice(lineIndex, 0, patchLine.slice(1));
                            lineIndex++;
                        } else if (patchLine.startsWith('-')) {
                            // 删除行
                            lines.splice(lineIndex, 1);
                        } else if (patchLine.startsWith(' ')) {
                            // 未更改的行
                            lineIndex++;
                        }
                        i++;
                    }
                    continue;
                }
            }
            i++;
        }
        
        return lines.join('\n');
    }

    /**
     * 统计差异
     */
    getStats(diff: DiffLine[]): { additions: number; deletions: number; changes: number } {
        let additions = 0;
        let deletions = 0;
        
        for (const line of diff) {
            if (line.type === 'add') additions++;
            if (line.type === 'remove') deletions++;
        }
        
        return {
            additions,
            deletions,
            changes: additions + deletions,
        };
    }
}

// ============================================================================
// 单例实例
// ============================================================================

let diffEngineInstance: DiffEngine | null = null;

/**
 * 获取 DiffEngine 实例
 */
export function getDiffEngine(): DiffEngine {
    if (!diffEngineInstance) {
        diffEngineInstance = new DiffEngine();
    }
    return diffEngineInstance;
}

/**
 * 创建新的 DiffEngine 实例
 */
export function createDiffEngine(): DiffEngine {
    return new DiffEngine();
}

export default DiffEngine;
