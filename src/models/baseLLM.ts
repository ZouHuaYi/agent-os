export interface LLMGenerateInput {
  system?: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface LLM {
  generate(input: LLMGenerateInput): Promise<string>;
}
