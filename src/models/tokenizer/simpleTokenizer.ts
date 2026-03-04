import { Tokenizer } from "../baseTokenizer";
import { getAppConfig } from "../../config/appConfig";

export class SimpleTokenizer implements Tokenizer {
  async countTokens(text: string): Promise<number> {
    const charsPerToken = Math.max(1, getAppConfig().models.tokenizer.charsPerToken);
    return Math.ceil(String(text ?? "").length / charsPerToken);
  }

  async split(text: string, maxTokens: number): Promise<string[]> {
    const content = String(text ?? "");
    const words = content.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return [""];
    }

    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += maxTokens) {
      chunks.push(words.slice(i, i + maxTokens).join(" "));
    }
    return chunks;
  }
}
