import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";

export function getLLM(modelType: "fast" | "accurate" = "accurate"): BaseChatModel {
  if (process.env.ANTHROPIC_API_KEY) {
    return new ChatAnthropic({
      modelName: modelType === "fast" ? "claude-3-5-haiku-20241022" : "claude-3-5-sonnet-20241022",
      temperature: 0,
    });
  }

  if (process.env.OPENAI_API_KEY) {
    return new ChatOpenAI({
      modelName: modelType === "fast" ? "gpt-4o-mini" : "gpt-4o",
      temperature: 0,
    });
  }

  throw new Error(
    "Missing LLM API key. Please set ANTHROPIC_API_KEY or OPENAI_API_KEY in your environment or .env file."
  );
}
