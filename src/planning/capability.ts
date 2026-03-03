import { skillRegistry } from "../skills/bootstrap";

export interface CapabilityMatch {
  requiredTools: string[];
  missingTools: string[];
}

export function matchCapability(task: string): CapabilityMatch {
  const requiredTools: string[] = ["llm"];
  if (/search|find|lookup/i.test(task)) {
    requiredTools.push("search");
  }
  if (/run|execute|code/i.test(task)) {
    requiredTools.push("codeExec");
  }
  const missingTools = requiredTools.filter((tool) => !skillRegistry.has(tool));
  return { requiredTools, missingTools };
}
