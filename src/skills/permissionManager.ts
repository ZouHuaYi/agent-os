export interface SkillPermissionPolicy {
  defaultAllow: boolean;
  allowlist: string[];
  denylist: string[];
}

export interface SkillPermissionContext {
  agentId: string;
  taskId: string;
}

export class SkillPermissionManager {
  constructor(private readonly policy: SkillPermissionPolicy) {}

  canUse(skillId: string, _context: SkillPermissionContext): boolean {
    if (this.policy.denylist.includes(skillId)) {
      return false;
    }

    if (this.policy.allowlist.length > 0) {
      return this.policy.allowlist.includes(skillId);
    }

    return this.policy.defaultAllow;
  }
}
