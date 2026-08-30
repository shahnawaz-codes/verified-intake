import { AgentStateType } from "../state";
import { TrajectoryEvent } from "../../trajectory";
import { getLLM, hasConfiguredLLMKey } from "../../llm";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

const EXTRACT_SYSTEM_PROMPT = `You are a CRM Data Extraction Agent. Read the raw email text and extract structured candidate/lead information.

Return a JSON object with:
1. "extractedFields":
   - "contactName": Full name of candidate or referred person.
   - "contactEmail": Email address of the candidate.
   - "roleOfInterest": Position/title requested or discussed.
   - "source": Lead origin ("direct application", "referral", "recruiter outreach", "other").
   - "nextAction": Inferred next action ("schedule call", "add to pipeline", "needs-info", "reject").
2. "fieldConfidence": A confidence score (0.0 to 1.0) for each of the 5 fields based on how explicit the evidence is in the text.
3. "reasoning": A 1-2 sentence explanation of your extraction logic.

Return ONLY valid JSON.`;

export async function extractNode(state: AgentStateType) {
  const timestamp = new Date().toISOString();

  if (!hasConfiguredLLMKey()) {
    throw new Error(
      "[extractNode] No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file before running."
    );
  }

  const llm = getLLM("fast");
  const res = await llm.invoke([
    new SystemMessage(EXTRACT_SYSTEM_PROMPT),
    new HumanMessage(`Email text:\n"""\n${state.emailRaw}\n"""`),
  ]);

  const content = typeof res.content === "string" ? res.content : JSON.stringify(res.content);
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`[extractNode] LLM did not return valid JSON: ${content}`);
  }

  const parsed = JSON.parse(jsonMatch[0]);
  const extractedFields = parsed.extractedFields || {};
  const fieldConfidence = parsed.fieldConfidence || {};
  const reasoning = parsed.reasoning || "Initial extraction completed via LLM API call.";

  const event: TrajectoryEvent = {
    node: "extract",
    timestamp,
    input: { emailId: state.emailId, emailRaw: state.emailRaw },
    output: { extractedFields, fieldConfidence },
    reasoning,
  };

  return {
    extractedFields,
    fieldConfidence,
    trajectory: [event],
  };
}
