import { skillRegistry } from "../skills/bootstrap";

export interface CapabilityMatch {
  requiredTools: string[];
  missingTools: string[];
}

export function matchCapability(task: string): CapabilityMatch {
  const requiredTools: string[] = ["llm"];
  if (/search|find|lookup|搜索|查找|查询|检索/i.test(task)) {
    requiredTools.push("search");
  }
  if (/run|execute|code|运行|执行|代码|计算/i.test(task)) {
    requiredTools.push("codeExec");
  }
  const missingTools = requiredTools.filter((tool) => !skillRegistry.has(tool));
  return { requiredTools, missingTools };
}
