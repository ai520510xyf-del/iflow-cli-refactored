/**
 * iFlow CLI - ModelProvider 模块
 * 从 bundle 重构的可运行版本
 */

// ============================================================================
// 模型能力定义
// ============================================================================

export interface ModelCapability {
    modelId: string;
    modelName: string;
    provider: string;
    maxTokens: number;
    maxOutputTokens: number;
    supportsVision: boolean;
    supportsFunctionCalling: boolean;
    supportsStreaming: boolean;
    supportsThinking: boolean;
    supportsCodeExecution: boolean;
    maxThinkingTokens?: number;
    supportedReasoningLevels?: string[];
    contextWindow: number;
    inputPrice?: number;  // per 1M tokens
    outputPrice?: number; // per 1M tokens
}

// ============================================================================
// 默认模型能力配置
// ============================================================================

export const DEFAULT_MODEL_CAPABILITIES: Record<string, ModelCapability> = {
    'glm-5': {
        modelId: 'glm-5',
        modelName: 'GLM-5',
        provider: 'iflow',
        maxTokens: 128000,
        maxOutputTokens: 4096,
        supportsVision: false,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: true,
        supportsCodeExecution: false,
        maxThinkingTokens: 8192,
        contextWindow: 128000,
    },
    'glm-4': {
        modelId: 'glm-4',
        modelName: 'GLM-4',
        provider: 'iflow',
        maxTokens: 128000,
        maxOutputTokens: 4096,
        supportsVision: true,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: false,
        supportsCodeExecution: false,
        contextWindow: 128000,
    },
    'glm-4-flash': {
        modelId: 'glm-4-flash',
        modelName: 'GLM-4 Flash',
        provider: 'iflow',
        maxTokens: 128000,
        maxOutputTokens: 4096,
        supportsVision: false,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: false,
        supportsCodeExecution: false,
        contextWindow: 128000,
    },
    'gemini-2.5-pro': {
        modelId: 'gemini-2.5-pro',
        modelName: 'Gemini 2.5 Pro',
        provider: 'google',
        maxTokens: 200000,
        maxOutputTokens: 8192,
        supportsVision: true,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: true,
        supportsCodeExecution: true,
        maxThinkingTokens: 16384,
        contextWindow: 200000,
    },
    'claude-4-sonnet': {
        modelId: 'claude-4-sonnet',
        modelName: 'Claude 4 Sonnet',
        provider: 'anthropic',
        maxTokens: 200000,
        maxOutputTokens: 8192,
        supportsVision: true,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: true,
        supportsCodeExecution: false,
        maxThinkingTokens: 16000,
        contextWindow: 200000,
    },
    'gpt-4.1': {
        modelId: 'gpt-4.1',
        modelName: 'GPT-4.1',
        provider: 'openai',
        maxTokens: 128000,
        maxOutputTokens: 16384,
        supportsVision: true,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: false,
        supportsCodeExecution: false,
        contextWindow: 128000,
    },
    'o3': {
        modelId: 'o3',
        modelName: 'O3',
        provider: 'openai',
        maxTokens: 200000,
        maxOutputTokens: 100000,
        supportsVision: true,
        supportsFunctionCalling: true,
        supportsStreaming: true,
        supportsThinking: true,
        supportsCodeExecution: false,
        maxThinkingTokens: 100000,
        contextWindow: 200000,
    },
};

// ============================================================================
// 模型配置接口
// ============================================================================

export interface ModelConfig {
    model: string;
    embeddingModel?: string;
    temperature?: number;
    topP?: number;
    maxTokens?: number;
    systemPrompt?: string;
    stopSequences?: string[];
}

// ============================================================================
// 嵌入模型配置
// ============================================================================

export const DEFAULT_EMBEDDING_MODELS: Record<string, { dimension: number }> = {
    'text-embedding-3-small': { dimension: 1536 },
    'text-embedding-3-large': { dimension: 3072 },
    'embedding-3': { dimension: 2048 },
};

// ============================================================================
// ModelProvider 类
// ============================================================================

export class ModelProvider {
    private capabilities: Map<string, ModelCapability>;
    private currentModel: string;
    private embeddingModel: string;

    constructor(defaultModel: string = 'glm-5') {
        this.capabilities = new Map(
            Object.entries(DEFAULT_MODEL_CAPABILITIES)
        );
        this.currentModel = defaultModel;
        this.embeddingModel = 'text-embedding-3-small';
    }

    // ============ 模型管理 ============

    getModel(): string {
        return this.currentModel;
    }

    setModel(model: string): void {
        this.currentModel = model;
    }

    getEmbeddingModel(): string {
        return this.embeddingModel;
    }

    setEmbeddingModel(model: string): void {
        this.embeddingModel = model;
    }

    // ============ 模型能力查询 ============

    getModelCapability(modelId?: string): ModelCapability | undefined {
        const id = modelId || this.currentModel;
        return this.capabilities.get(id.toLowerCase());
    }

    supportsVision(modelId?: string): boolean {
        return this.getModelCapability(modelId)?.supportsVision ?? false;
    }

    supportsFunctionCalling(modelId?: string): boolean {
        return this.getModelCapability(modelId)?.supportsFunctionCalling ?? false;
    }

    supportsThinking(modelId?: string): boolean {
        return this.getModelCapability(modelId)?.supportsThinking ?? false;
    }

    supportsStreaming(modelId?: string): boolean {
        return this.getModelCapability(modelId)?.supportsStreaming ?? true;
    }

    getMaxTokens(modelId?: string): number {
        return this.getModelCapability(modelId)?.maxTokens ?? 4096;
    }

    getMaxOutputTokens(modelId?: string): number {
        return this.getModelCapability(modelId)?.maxOutputTokens ?? 4096;
    }

    getMaxThinkingTokens(modelId?: string): number | null {
        return this.getModelCapability(modelId)?.maxThinkingTokens ?? null;
    }

    getSupportedReasoningLevels(modelId?: string): string[] {
        return this.getModelCapability(modelId)?.supportedReasoningLevels ?? [];
    }

    getContextWindow(modelId?: string): number {
        return this.getModelCapability(modelId)?.contextWindow ?? 4096;
    }

    // ============ 模型注册 ============

    registerModel(capability: ModelCapability): void {
        this.capabilities.set(capability.modelId.toLowerCase(), capability);
    }

    unregisterModel(modelId: string): boolean {
        return this.capabilities.delete(modelId.toLowerCase());
    }

    getAllModels(): ModelCapability[] {
        return Array.from(this.capabilities.values());
    }

    getModelsByProvider(provider: string): ModelCapability[] {
        return this.getAllModels().filter(
            (m) => m.provider.toLowerCase() === provider.toLowerCase()
        );
    }

    // ============ 价格计算 ============

    estimateCost(
        inputTokens: number,
        outputTokens: number,
        modelId?: string
    ): number {
        const capability = this.getModelCapability(modelId);
        if (!capability || !capability.inputPrice || !capability.outputPrice) {
            return 0;
        }

        const inputCost = (inputTokens / 1000000) * capability.inputPrice;
        const outputCost = (outputTokens / 1000000) * capability.outputPrice;

        return inputCost + outputCost;
    }

    // ============ 模型验证 ============

    isValidModel(modelId: string): boolean {
        return this.capabilities.has(modelId.toLowerCase());
    }

    validateModelOrThrow(modelId: string): void {
        if (!this.isValidModel(modelId)) {
            throw new Error(`Invalid model: ${modelId}`);
        }
    }

    // ============ 模型别名 ============

    private modelAliases: Record<string, string> = {
        'glm5': 'glm-5',
        'glm4': 'glm-4',
        'gpt4': 'gpt-4.1',
        'gpt-4': 'gpt-4.1',
        'claude': 'claude-4-sonnet',
        'gemini': 'gemini-2.5-pro',
    };

    resolveModelAlias(modelId: string): string {
        const normalized = modelId.toLowerCase().replace(/[\s_-]/g, '');
        return this.modelAliases[normalized] || modelId;
    }
}

// ============================================================================
// 全局单例
// ============================================================================

let globalModelProvider: ModelProvider | null = null;

export function getModelProvider(): ModelProvider {
    if (!globalModelProvider) {
        globalModelProvider = new ModelProvider();
    }
    return globalModelProvider;
}

export function resetModelProvider(): void {
    globalModelProvider = null;
}

export function createModelProvider(defaultModel?: string): ModelProvider {
    return new ModelProvider(defaultModel);
}
