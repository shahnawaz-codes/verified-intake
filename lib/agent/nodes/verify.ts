import { AgentStateType } from "../state";
import { TrajectoryEvent } from "../../trajectory";
import { getLLM, hasConfiguredLLMKey } from "../../llm";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";

const VERIFY_SYSTEM_PROMPT = `You are an independent, adversarial CRM Data Verification Agent.
Your job is to audit the output of an initial extraction system against the raw email text.

Check for:
1. False Applicant / Adversarial Context: Is contactName actually an applicant, or an HR manager / rejection sender?
2. Missing Required Fields: Are contactName or contactEmail missing or incomplete?
3. Multi-Intent / Dual Roles: Is the candidate applying for two separate roles simultaneously?
4. Field Hallucinations: Did the extractor invent information not present in the raw text?

Return a JSON object with:
- "overallConfidence" (number 0.0 to 1.0): Your final verified confidence score.
- "verificationNotes" (array of strings): Detailed bullet points explaining discrepancies, warnings, missing fields, or validation passes.
- "reasoning" (string): Short summary of your audit conclusion.

Return ONLY valid JSON.`;

export async function verifyNode(state: AgentStateType) {
  const timestamp = new Date().toISOString();

  if (!hasConfiguredLLMKey()) {
    throw new Error(
      "[verifyNode] No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file before running."
    );
  }

  const llm = getLLM("accurate");
  const res = await llm.invoke([
    new SystemMessage(VERIFY_SYSTEM_PROMPT),
    new HumanMessage(`Raw Email Text:\n"""\n${state.emailRaw}\n"""\n\nExtracted Fields to Audit:\n${JSON.stringify(state.extractedFields, null, 2)}`),
  ]);

  const content = typeof res.content === "string" ? res.content : JSON.stringify(res.content);
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(`[verifyNode] LLM did not return valid JSON: ${content}`);
  }

  const parsed = JSON.parse(jsonMatch[0]);
  const overallConfidence = typeof parsed.overallConfidence === "number" ? parsed.overallConfidence : 0.5;
  const verificationNotes = Array.isArray(parsed.verificationNotes) ? parsed.verificationNotes : ["Verification completed."];
  const reasoning = parsed.reasoning || "Adversarial verification audit completed via LLM API call.";

  const event: TrajectoryEvent = {
    node: "verify",
    timestamp,
    input: {
      emailRaw: state.emailRaw,
      extractedFields: state.extractedFields,
      fieldConfidence: state.fieldConfidence,
    },
    output: {
      overallConfidence,
      verificationNotes,
    },
    reasoning,
  };

  return {
    overallConfidence,
    verificationNotes,
    trajectory: [event],
  };
}
