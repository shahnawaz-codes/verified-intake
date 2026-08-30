import fs from "fs";
import path from "path";
import { getLLM, hasConfiguredLLMKey } from "../lib/llm";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

export interface BaselineResult {
  emailId: string;
  rawText: string;
  extractedFields: {
    contactName?: string;
    contactEmail?: string;
    roleOfInterest?: string;
    source?: string;
    nextAction?: string;
  };
  rawResponse: string;
  timestamp: string;
}

const SYSTEM_PROMPT = `You are an email parsing assistant. Extract structured CRM fields from inbound recruiting emails.
Return ONLY a JSON object with the following fields:
- contactName (string): Full name of the candidate or person referred.
- contactEmail (string): Email address of the candidate.
- roleOfInterest (string): The job title or role mentioned.
- source (string): Origin of the lead (e.g., "direct application", "referral", "recruiter outreach", "other").
- nextAction (string): Suggested next action ("schedule call", "add to pipeline", "needs-info", "reject").

Do not include any explanation or markdown formatting outside the JSON object.`;

export async function runBaseline() {
  console.log("=== RUNNING PHASE 1 BASELINE EXTRACTOR (LIVE LLM) ===");

  if (!hasConfiguredLLMKey()) {
    throw new Error(
      "[runBaseline] No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file before running."
    );
  }

  const emailsPath = path.join(process.cwd(), "data", "emails.json");
  const emails = JSON.parse(fs.readFileSync(emailsPath, "utf-8"));

  console.log("⚡ Calling live LLM API for baseline extraction...");
  const results: BaselineResult[] = [];
  const llm = getLLM("fast");

  for (const item of emails) {
    console.log(`Processing ${item.id}...`);

    const response = await llm.invoke([
      new SystemMessage(SYSTEM_PROMPT),
      new HumanMessage(`Email text:\n"""\n${item.rawText}\n"""`),
    ]);

    const rawResponse = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
    const jsonMatch = rawResponse.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error(`Baseline LLM call failed to return JSON for ${item.id}: ${rawResponse}`);
    }

    const extractedFields = JSON.parse(jsonMatch[0]);

    results.push({
      emailId: item.id,
      rawText: item.rawText,
      extractedFields,
      rawResponse,
      timestamp: new Date().toISOString(),
    });
  }

  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const outputPath = path.join(resultsDir, "baseline_raw.json");
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), "utf-8");
  console.log(`✓ Baseline raw results saved to ${outputPath}`);
  return results;
}

if (require.main === module) {
  runBaseline().catch((err) => {
    console.error("Baseline execution failed:", err);
    process.exit(1);
  });
}
