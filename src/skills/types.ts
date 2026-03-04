export type SkillGroup = "core" | "data" | "external";

export interface SkillContext {
  taskId: string;
  agentId: string;
  timeout: number;
  successScore?: number;
}

export interface SkillResult {
  success: boolean;
  output: unknown;
  cost: number;
  error?: string;
}

export interface Skill {
  id: string;
  description: string;
  group: SkillGroup;
  costWeight: number;
  execute(input: unknown, context: SkillContext): Promise<SkillResult>;
}

export interface SkillStats {
  totalCalls: number;
  successCalls: number;
  totalScore: number;
  totalCost: number;
  recentWindow: number[];
}

export interface SkillSelectionPolicy {
  tau: number;
  costWeight: number;
  fatigueWeight: number;
}

export interface SkillExposurePolicy {
  maxVisible: number;
  stageBased: boolean;
  embeddingFilter: boolean;
  allowEscalation: boolean;
  semanticTopK: number;
  escalationStep: number;
}
