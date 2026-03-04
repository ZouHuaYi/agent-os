export interface Tokenizer {
  countTokens(text: string): Promise<number>;
  split(text: string, maxTokens: number): Promise<string[]>;
}
