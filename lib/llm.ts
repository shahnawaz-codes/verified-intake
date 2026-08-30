import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatAnthropic } from "@langchain/anthropic";
import { ChatOpenAI } from "@langchain/openai";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";

export function getLLM(modelType: "fast" | "accurate" = "accurate"): BaseChatModel {
  const googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (googleKey) {
    const targetModel = "gemini-3.5-flash-lite";
    return new ChatGoogleGenerativeAI({
      apiKey: googleKey,
      model: targetModel,
      temperature: 0,
    });
  }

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
    "No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file."
  );
}

export function hasConfiguredLLMKey(): boolean {
  return Boolean(
    process.env.GOOGLE_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.ANTHROPIC_API_KEY ||
    process.env.OPENAI_API_KEY
  );
}
