import { LLM, LLMGenerateInput } from "./baseLLM";

export class LocalLLM implements LLM {
  async generate(input: LLMGenerateInput): Promise<string> {
    return `LLM Response for: ${input.prompt}`;
  }
}
