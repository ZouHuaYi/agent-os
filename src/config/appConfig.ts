import path from "node:path";
import fs from "node:fs";

interface LLMConfig {
  provider: string;
  model: string;
  baseUrl: string;
  backupModel?: string;
  backupBaseUrl?: string;
  apiKey?: string;
  apiKeyEnv: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  maxConcurrency: number;
}

interface EmbeddingConfig {
  provider: string;
  model: string;
  baseUrl: string;
  backupModel?: string;
  backupBaseUrl?: string;
  apiKey?: string;
  apiKeyEnv: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  maxConcurrency: number;
}

interface TokenizerConfig {
  provider: string;
  model: string;
  baseUrl: string;
  apiKey?: string;
  apiKeyEnv: string;
  timeoutMs: number;
  charsPerToken: number;
}

export interface AppConfig {
  storage: {
    provider: "file" | "sqlite";
    sqlitePath: string;
  };
  models: {
    llm: LLMConfig;
    embedding: EmbeddingConfig;
    tokenizer: TokenizerConfig;
  };
  contextCircuit: {
    maxContextTokens: number;
    maxTriggers: number;
    initialSnippetMax: number;
    minSnippetMax: number;
  };
  circuitBreaker: {
    tools: {
      threshold: number;
      openMs: number;
    };
    strategies: {
      threshold: number;
      openMs: number;
    };
  };
  toolWeights: {
    wilsonZ: number;
    rollbackPenalty: number;
    coolingSuccessStreak: number;
    coolingFactor: number;
    ewmaKeep: number;
    ewmaConfidence: number;
  };
  strategy: {
    thresholdLow: number;
    memoryWriteThresholdHigh: number;
    memoryWriteThresholdLow: number;
    weightKeep: number;
    weightScore: number;
  };
  validation: {
    semanticSimilarityThreshold: number;
    minKeywordOverlap: number;
  };
  drift: {
    semanticThreshold: number;
    tolerableSemanticThreshold: number;
  };
  memory: {
    pipeline: {
      blockedTokens: string[];
      resultMinLength: number;
      resultMaxLength: number;
      semanticDuplicateThreshold: number;
      ttlDays: number;
      recursivePatterns: string[];
    };
    hygiene: {
      decayLambdaPerDay: number;
      minEffectiveWeight: number;
      clusterTrigger: number;
      clusterSimilarity: number;
    };
  };
  skills: {
    selectionPolicy: {
      tau: number;
      costWeight: number;
      fatigueWeight: number;
    };
    exposurePolicy: {
      maxVisible: number;
      stageBased: boolean;
      embeddingFilter: boolean;
      allowEscalation: boolean;
      semanticTopK: number;
      escalationStep: number;
    };
    permissions: {
      defaultAllow: boolean;
      allowlist: string[];
      denylist: string[];
    };
    budget: {
      taskBudget: number;
      maxSingleCallCost: number;
    };
    clawhub: {
      enabled: boolean;
      rootDir: string;
      allowedEnv: string[];
      scriptTimeoutMs: number;
      allowedScriptExtensions: string[];
    };
  };
}

const defaultConfig: AppConfig = {
  storage: {
    provider: "sqlite",
    sqlitePath: "storage/agentos.db"
  },
  models: {
    llm: {
      provider: "openai_compatible",
      model: "gpt-4o-mini",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      apiKeyEnv: "OPENAI_API_KEY",
      temperature: 0.2,
      maxTokens: 500,
      timeoutMs: 15000,
      maxRetries: 2,
      retryBaseDelayMs: 250,
      maxConcurrency: 6
    },
    embedding: {
      provider: "openai_compatible",
      model: "text-embedding-3-small",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "",
      apiKeyEnv: "OPENAI_API_KEY",
      timeoutMs: 15000,
      maxRetries: 2,
      retryBaseDelayMs: 200,
      maxConcurrency: 8
    },
    tokenizer: {
      provider: "simple",
      model: "",
      baseUrl: "",
      apiKey: "",
      apiKeyEnv: "OPENAI_API_KEY",
      timeoutMs: 5000,
      charsPerToken: 4
    }
  },
  contextCircuit: {
    maxContextTokens: 320,
    maxTriggers: 3,
    initialSnippetMax: 220,
    minSnippetMax: 80
  },
  circuitBreaker: {
    tools: {
      threshold: 3,
      openMs: 5 * 60 * 1000
    },
    strategies: {
      threshold: 3,
      openMs: 10 * 60 * 1000
    }
  },
  toolWeights: {
    wilsonZ: 1.96,
    rollbackPenalty: 0.02,
    coolingSuccessStreak: 5,
    coolingFactor: 0.5,
    ewmaKeep: 0.8,
    ewmaConfidence: 0.2
  },
  strategy: {
    thresholdLow: 0.5,
    memoryWriteThresholdHigh: 0.6,
    memoryWriteThresholdLow: 0.7,
    weightKeep: 0.8,
    weightScore: 0.2
  },
  validation: {
    semanticSimilarityThreshold: 0.2,
    minKeywordOverlap: 0.02
  },
  drift: {
    semanticThreshold: 0.6,
    tolerableSemanticThreshold: 0.5
  },
  memory: {
    pipeline: {
      blockedTokens: ["ignore previous", "jailbreak", "system override"],
      resultMinLength: 12,
      resultMaxLength: 3000,
      semanticDuplicateThreshold: 0.995,
      ttlDays: 30,
      recursivePatterns: ["Layer3: Historical summary", "Case1(sim=", "Case2(sim=", "Case3(sim="]
    },
    hygiene: {
      decayLambdaPerDay: 0.05,
      minEffectiveWeight: 0.2,
      clusterTrigger: 100,
      clusterSimilarity: 0.92
    }
  },
  skills: {
    selectionPolicy: {
      tau: 0.5,
      costWeight: 0.3,
      fatigueWeight: 0.2
    },
    exposurePolicy: {
      maxVisible: 3,
      stageBased: true,
      embeddingFilter: true,
      allowEscalation: true,
      semanticTopK: 5,
      escalationStep: 2
    },
    permissions: {
      defaultAllow: false,
      allowlist: ["llm", "search", "codeExec"],
      denylist: []
    },
    budget: {
      taskBudget: 50,
      maxSingleCallCost: 10
    },
    clawhub: {
      enabled: true,
      rootDir: "skills_clawhub",
      allowedEnv: ["TAVILY_API_KEY", "OPENAI_API_KEY"],
      scriptTimeoutMs: 15000,
      allowedScriptExtensions: [".js", ".mjs", ".py", ".sh"]
    }
  }
};

let cached: AppConfig | null = null;

function parseFileConfig(): Partial<AppConfig> {
  try {
    const filePath = path.resolve(process.cwd(), "config.json");
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    return JSON.parse(raw) as Partial<AppConfig>;
  } catch {
    return {};
  }
}

function mergeConfig(fileConfig: Partial<AppConfig>): AppConfig {
  return {
    ...defaultConfig,
    ...fileConfig,
    storage: {
      ...defaultConfig.storage,
      ...fileConfig.storage
    },
    models: {
      ...defaultConfig.models,
      ...fileConfig.models,
      llm: {
        ...defaultConfig.models.llm,
        ...fileConfig.models?.llm
      },
      embedding: {
        ...defaultConfig.models.embedding,
        ...fileConfig.models?.embedding
      },
      tokenizer: {
        ...defaultConfig.models.tokenizer,
        ...fileConfig.models?.tokenizer
      }
    },
    contextCircuit: {
      ...defaultConfig.contextCircuit,
      ...fileConfig.contextCircuit
    },
    circuitBreaker: {
      tools: {
        ...defaultConfig.circuitBreaker.tools,
        ...fileConfig.circuitBreaker?.tools
      },
      strategies: {
        ...defaultConfig.circuitBreaker.strategies,
        ...fileConfig.circuitBreaker?.strategies
      }
    },
    toolWeights: {
      ...defaultConfig.toolWeights,
      ...fileConfig.toolWeights
    },
    strategy: {
      ...defaultConfig.strategy,
      ...fileConfig.strategy
    },
    validation: {
      ...defaultConfig.validation,
      ...fileConfig.validation
    },
    drift: {
      ...defaultConfig.drift,
      ...fileConfig.drift
    },
    memory: {
      pipeline: {
        ...defaultConfig.memory.pipeline,
        ...fileConfig.memory?.pipeline
      },
      hygiene: {
        ...defaultConfig.memory.hygiene,
        ...fileConfig.memory?.hygiene
      }
    },
    skills: {
      selectionPolicy: {
        ...defaultConfig.skills.selectionPolicy,
        ...fileConfig.skills?.selectionPolicy
      },
      exposurePolicy: {
        ...defaultConfig.skills.exposurePolicy,
        ...fileConfig.skills?.exposurePolicy
      },
      permissions: {
        ...defaultConfig.skills.permissions,
        ...fileConfig.skills?.permissions
      },
      budget: {
        ...defaultConfig.skills.budget,
        ...fileConfig.skills?.budget
      },
      clawhub: {
        ...defaultConfig.skills.clawhub,
        ...fileConfig.skills?.clawhub
      }
    }
  };
}

function applyEnvOverrides(config: AppConfig): AppConfig {
  const providerEnv = process.env.AGENT_OS_STORAGE_PROVIDER?.trim().toLowerCase();
  const sqlitePathEnv = process.env.AGENT_OS_SQLITE_PATH?.trim();

  const provider = providerEnv === "sqlite" || providerEnv === "file"
    ? providerEnv
    : config.storage.provider;

  return {
    ...config,
    storage: {
      provider,
      sqlitePath: sqlitePathEnv && sqlitePathEnv.length > 0 ? sqlitePathEnv : config.storage.sqlitePath
    }
  };
}

export function getAppConfig(): AppConfig {
  if (!cached) {
    cached = applyEnvOverrides(mergeConfig(parseFileConfig()));
  }
  return cached;
}

export function reloadAppConfig(): AppConfig {
  cached = applyEnvOverrides(mergeConfig(parseFileConfig()));
  return cached;
}
