import { Lifecycle } from "./lifecycle";
import { logger } from "../utils/logger";
import { incrementCounter } from "../observability/metrics";

export class Kernel {
  readonly lifecycle = new Lifecycle();

  move(stage: Parameters<Lifecycle["setStage"]>[0]): void {
    this.lifecycle.setStage(stage);
    logger.info("stage", stage);
    void incrementCounter("agent_stage_total", { stage });
  }
}
