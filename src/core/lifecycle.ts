export type AgentStage = "init" | "planning" | "executing" | "validating" | "scoring" | "memory" | "done";

export class Lifecycle {
  private stage: AgentStage = "init";

  setStage(stage: AgentStage): void {
    this.stage = stage;
  }

  getStage(): AgentStage {
    return this.stage;
  }
}
