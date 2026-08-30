import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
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

  throw new Error(
    "No LLM API key configured. Please set GOOGLE_API_KEY or GEMINI_API_KEY in your .env file."
  );
}

export function hasConfiguredLLMKey(): boolean {
  return Boolean(
    process.env.GOOGLE_API_KEY ||
    process.env.GEMINI_API_KEY
  );
}
