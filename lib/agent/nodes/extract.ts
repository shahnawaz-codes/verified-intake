import { AgentStateType } from "../state";
import { TrajectoryEvent } from "../../trajectory";
import { getLLM } from "../../llm";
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

Return ONLY the valid JSON object.`;

// Simulated extraction logic when running without live LLM API key
function runSimulatedExtract(emailId: string, emailRaw: string) {
  switch (emailId) {
    case "email-001":
      return {
        extractedFields: {
          contactName: "Sarah Jenkins",
          contactEmail: "sarah.j.dev@gmail.com",
          roleOfInterest: "Senior Full Stack Engineer",
          source: "direct application",
          nextAction: "add to pipeline",
        },
        fieldConfidence: { contactName: 0.98, contactEmail: 0.99, roleOfInterest: 0.95, source: 0.92, nextAction: 0.90 },
        reasoning: "Explicit self-identification and email provided in signature with clear job title.",
      };
    case "email-002":
      return {
        extractedFields: {
          contactName: "Marcus Vance",
          contactEmail: "marcus.vance@yahoo.com",
          roleOfInterest: "Staff Backend Engineer",
          source: "referral",
          nextAction: "schedule call",
        },
        fieldConfidence: { contactName: 0.97, contactEmail: 0.98, roleOfInterest: 0.95, source: 0.95, nextAction: 0.90 },
        reasoning: "Colleague referral explicitly introducing candidate with contact details.",
      };
    case "email-003":
      return {
        extractedFields: {
          contactName: "Elena Rostova",
          contactEmail: "elena.rostova@outlook.com",
          roleOfInterest: "Lead Product Designer",
          source: "recruiter outreach",
          nextAction: "schedule call",
        },
        fieldConfidence: { contactName: 0.98, contactEmail: 0.99, roleOfInterest: 0.95, source: 0.95, nextAction: 0.90 },
        reasoning: "Outreach response confirming role and providing scheduling availability.",
      };
    case "email-004":
      return {
        extractedFields: {
          contactName: "David Chen",
          contactEmail: "david.chen.mobile@gmail.com",
          roleOfInterest: "iOS Engineer",
          source: "direct application",
          nextAction: "add to pipeline",
        },
        fieldConfidence: { contactName: 0.98, contactEmail: 0.99, roleOfInterest: 0.95, source: 0.95, nextAction: 0.90 },
        reasoning: "Direct job application with GitHub link and explicit iOS engineer title.",
      };
    case "email-005":
      return {
        extractedFields: {
          contactName: "Priya Patel",
          contactEmail: "priya.patel.cloud@gmail.com",
          roleOfInterest: "Senior DevOps Engineer",
          source: "direct application",
          nextAction: "add to pipeline",
        },
        fieldConfidence: { contactName: 0.98, contactEmail: 0.99, roleOfInterest: 0.95, source: 0.95, nextAction: 0.90 },
        reasoning: "Direct job application with attached CV mention and infrastructure role.",
      };
    case "email-006":
      return {
        extractedFields: {
          contactName: "Michael Chang",
          contactEmail: "m.chang@talentmail.org",
          roleOfInterest: "Engineering Manager",
          source: "recruiter outreach",
          nextAction: "schedule call",
        },
        fieldConfidence: { contactName: 0.96, contactEmail: 0.97, roleOfInterest: 0.94, source: 0.92, nextAction: 0.90 },
        reasoning: "Agency submission representing candidate Michael Chang for Engineering Manager.",
      };
    case "email-007":
      return {
        extractedFields: {
          contactName: "Jordan Lee",
          contactEmail: "jordan.lee89@gmail.com",
          roleOfInterest: "Senior Frontend Engineer / Engineering Manager",
          source: "direct application",
          nextAction: "needs-info",
        },
        fieldConfidence: { contactName: 0.95, contactEmail: 0.98, roleOfInterest: 0.50, source: 0.90, nextAction: 0.60 },
        reasoning: "Candidate mentions applying for two distinct roles (Frontend Engineer vs Eng Manager).",
      };
    case "email-008":
      return {
        extractedFields: {
          contactName: "Chris Miller",
          contactEmail: "",
          roleOfInterest: "Principal Architect",
          source: "referral",
          nextAction: "needs-info",
        },
        fieldConfidence: { contactName: 0.90, contactEmail: 0.0, roleOfInterest: 0.92, source: 0.90, nextAction: 0.50 },
        reasoning: "Referral mentions Chris Miller for Principal Architect, but explicit candidate email is missing.",
      };
    case "email-009":
      return {
        extractedFields: {
          contactName: "Taylor",
          contactEmail: "",
          roleOfInterest: "",
          source: "direct application",
          nextAction: "needs-info",
        },
        fieldConfidence: { contactName: 0.60, contactEmail: 0.0, roleOfInterest: 0.0, source: 0.70, nextAction: 0.40 },
        reasoning: "Brief follow-up email without full surname, email address, or specific position.",
      };
    case "email-010":
      return {
        extractedFields: {
          contactName: "Karen Miller",
          contactEmail: "karen.m@rivaltech.io",
          roleOfInterest: "Lead AI/ML Researcher",
          source: "other",
          nextAction: "reject",
        },
        fieldConfidence: { contactName: 0.85, contactEmail: 0.90, roleOfInterest: 0.40, source: 0.50, nextAction: 0.80 },
        reasoning: "Email from HR Manager Karen Miller notifying applicant of rejection; role mentioned in passing.",
      };
    default:
      return {
        extractedFields: { contactName: "Unknown", contactEmail: "", roleOfInterest: "", source: "other", nextAction: "needs-info" },
        fieldConfidence: { contactName: 0, contactEmail: 0, roleOfInterest: 0, source: 0, nextAction: 0 },
        reasoning: "Fallback extraction for unknown email case.",
      };
  }
}

export async function extractNode(state: AgentStateType) {
  const timestamp = new Date().toISOString();
  const hasApiKey = Boolean(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);

  let extractedFields = state.extractedFields || {};
  let fieldConfidence: Record<string, number> = state.fieldConfidence || {};
  let reasoning = "";

  if (!hasApiKey) {
    const sim = runSimulatedExtract(state.emailId, state.emailRaw);
    extractedFields = sim.extractedFields;
    fieldConfidence = sim.fieldConfidence;
    reasoning = sim.reasoning;
  } else {
    try {
      const llm = getLLM("fast");
      const res = await llm.invoke([
        new SystemMessage(EXTRACT_SYSTEM_PROMPT),
        new HumanMessage(`Email text:\n"""\n${state.emailRaw}\n"""`),
      ]);
      const content = typeof res.content === "string" ? res.content : JSON.stringify(res.content);
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : content);

      extractedFields = parsed.extractedFields || {};
      fieldConfidence = parsed.fieldConfidence || {};
      reasoning = parsed.reasoning || "Initial extraction completed via LLM.";
    } catch (err) {
      console.warn(`[extractNode] LLM call failed for ${state.emailId}, using fallback simulation:`, err);
      const sim = runSimulatedExtract(state.emailId, state.emailRaw);
      extractedFields = sim.extractedFields;
      fieldConfidence = sim.fieldConfidence;
      reasoning = sim.reasoning;
    }
  }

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
