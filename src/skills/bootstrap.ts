import { CodeExecTool } from "../tools/builtin/codeExecTool";
import { LLMTool } from "../tools/builtin/llmTool";
import { SearchTool } from "../tools/builtin/searchTool";
import { getAppConfig } from "../config/appConfig";
import { LocalToolSkill } from "./localToolSkill";
import { SkillRegistry } from "./registry";
import { SkillStatsManager } from "./statsManager";
import { SkillSelector } from "./selector";
import { SkillPermissionManager } from "./permissionManager";
import { SkillBudgetManager } from "./budgetManager";
import { SkillManager } from "./manager";
import { SkillExposureController } from "./exposureController";
import { loadClawHubSkills } from "./clawhubLoader";
import { SkillExposurePolicy, SkillSelectionPolicy } from "./types";

function defaultSelectionPolicy(): SkillSelectionPolicy {
  const cfg = getAppConfig().skills;
  return {
    tau: cfg.selectionPolicy.tau,
    costWeight: cfg.selectionPolicy.costWeight,
    fatigueWeight: cfg.selectionPolicy.fatigueWeight
  };
}

function defaultExposurePolicy(): SkillExposurePolicy {
  const cfg = getAppConfig().skills;
  return {
    maxVisible: cfg.exposurePolicy.maxVisible,
    stageBased: cfg.exposurePolicy.stageBased,
    embeddingFilter: cfg.exposurePolicy.embeddingFilter,
    allowEscalation: cfg.exposurePolicy.allowEscalation,
    semanticTopK: cfg.exposurePolicy.semanticTopK,
    escalationStep: cfg.exposurePolicy.escalationStep
  };
}

const registry = new SkillRegistry();
registry.register(new LocalToolSkill(new LLMTool(), "LLM generation and synthesis", "core", 1));
registry.register(new LocalToolSkill(new SearchTool(), "Retrieve relevant facts and references", "data", 0.6));
registry.register(new LocalToolSkill(new CodeExecTool(), "Run code and compute outputs", "external", 1.2));

const clawhubCfg = getAppConfig().skills.clawhub;
for (const skill of loadClawHubSkills({
  enabled: clawhubCfg.enabled,
  rootDir: clawhubCfg.rootDir,
  allowedEnv: clawhubCfg.allowedEnv,
  scriptTimeoutMs: clawhubCfg.scriptTimeoutMs,
  allowedScriptExtensions: clawhubCfg.allowedScriptExtensions
})) {
  registry.register(skill);
}

registry.lock();

const stats = new SkillStatsManager();
const selector = new SkillSelector(registry, stats);
const exposureController = new SkillExposureController(registry);
const permissions = new SkillPermissionManager({
  defaultAllow: getAppConfig().skills.permissions.defaultAllow,
  allowlist: getAppConfig().skills.permissions.allowlist,
  denylist: getAppConfig().skills.permissions.denylist
});
const budget = new SkillBudgetManager({
  taskBudget: getAppConfig().skills.budget.taskBudget,
  maxSingleCallCost: getAppConfig().skills.budget.maxSingleCallCost
});
const manager = new SkillManager(registry, stats, selector, permissions, budget);

export const skillRegistry = registry;
export const skillStatsManager = stats;
export const skillManager = manager;
export const skillExposureController = exposureController;
export const getSkillSelectionPolicy = defaultSelectionPolicy;
export const getSkillExposurePolicy = defaultExposurePolicy;
