import { AgentStateType } from "../state";
import { TrajectoryEvent } from "../../trajectory";
import { crmDb } from "../../db";

const CONFIDENCE_THRESHOLD = parseFloat(process.env.CONFIDENCE_THRESHOLD || "0.75");

// Side-effect function handler: Auto-commit record to mock CRM database
export function autoCommitHandler(state: AgentStateType) {
  const fields = state.extractedFields || {};
  crmDb.saveContact({
    id: `crm-${state.emailId}`,
    email_id: state.emailId,
    contact_name: fields.contactName || "Unknown",
    contact_email: fields.contactEmail || "unknown@crm.local",
    role_of_interest: fields.roleOfInterest,
    source: fields.source,
    next_action: fields.nextAction,
    overall_confidence: state.overallConfidence,
  });
  console.log(`[autoCommitHandler] Record for email ${state.emailId} (${fields.contactName}) auto-committed to CRM store.`);
}

// Side-effect function handler: Add record to human-in-the-loop escalation queue
export function escalationQueueHandler(state: AgentStateType) {
  const fields = state.extractedFields || {};
  crmDb.addEscalation({
    id: `esc-${state.emailId}`,
    email_id: state.emailId,
    raw_text: state.emailRaw,
    contact_name: fields.contactName,
    contact_email: fields.contactEmail,
    role_of_interest: fields.roleOfInterest,
    source: fields.source,
    next_action: fields.nextAction,
    overall_confidence: state.overallConfidence,
    field_confidence: JSON.stringify(state.fieldConfidence || {}),
    verification_notes: JSON.stringify(state.verificationNotes || []),
    status: "pending",
  });
  console.log(`[escalationQueueHandler] Record for email ${state.emailId} escalated to human review queue.`);
}

function isNoteRiskFlag(note: string): boolean {
  const n = note.toLowerCase().trim();
  // Ignore confirmation/pass notes starting with negations like "no multi-intent...", "no false applicant..."
  if (
    n.startsWith("no ") ||
    n.includes("no multi-intent") ||
    n.includes("no false applicant") ||
    n.includes("no missing") ||
    n.includes("no field hallucination") ||
    n.includes("no adversarial") ||
    n.includes("no discrepancies")
  ) {
    return false;
  }

  const hasMultiIntent = /multi-intent|dual role|multiple role|multiple position|two separate role|two distinct role|two position/i.test(n);
  const hasMissingInfo = /missing required|missing contact|missing field|incomplete contact/i.test(n);
  const hasMisattribution = /entity misattribution|misattribution|third-party|agency submission|false applicant|agency representation/i.test(n);

  return hasMultiIntent || hasMissingInfo || hasMisattribution;
}

export async function routeNode(state: AgentStateType) {
  const timestamp = new Date().toISOString();
  const fields = state.extractedFields || {};

  // Check required fields (contactName & contactEmail)
  const hasContactName = Boolean(fields.contactName && fields.contactName.trim().length > 0);
  const hasContactEmail = Boolean(fields.contactEmail && fields.contactEmail.trim().length > 0);
  const isConfidenceHigh = state.overallConfidence >= CONFIDENCE_THRESHOLD;

  const missingRequiredFields: string[] = [];
  if (!hasContactName) missingRequiredFields.push("contactName");
  if (!hasContactEmail) missingRequiredFields.push("contactEmail");

  const riskNotes = (state.verificationNotes || []).filter(isNoteRiskFlag);
  const hasEscalationTriggerNote = riskNotes.length > 0;

  const shouldEscalate = !isConfidenceHigh || missingRequiredFields.length > 0 || hasEscalationTriggerNote;
  const decision: "auto_commit" | "escalate" = shouldEscalate ? "escalate" : "auto_commit";

  let routingReason = "";
  if (missingRequiredFields.length > 0) {
    routingReason = `Escalating due to missing required field(s): ${missingRequiredFields.join(", ")}.`;
  } else if (hasEscalationTriggerNote) {
    routingReason = `Escalating due to verification risk audit note(s): "${riskNotes.join("; ")}".`;
  } else if (!isConfidenceHigh) {
    routingReason = `Escalating because overallConfidence (${state.overallConfidence.toFixed(2)}) is below threshold (${CONFIDENCE_THRESHOLD}).`;
  } else {
    routingReason = `Auto-committing to CRM because required fields are present, no verification risk flags found, and overallConfidence (${state.overallConfidence.toFixed(2)}) >= threshold (${CONFIDENCE_THRESHOLD}).`;
  }

  // Execute side-effect handlers (plain function calls, NOT separate LangGraph nodes)
  if (decision === "auto_commit") {
    autoCommitHandler(state);
  } else {
    escalationQueueHandler(state);
  }

  const event: TrajectoryEvent = {
    node: "route",
    timestamp,
    input: {
      overallConfidence: state.overallConfidence,
      extractedFields: state.extractedFields,
      confidenceThreshold: CONFIDENCE_THRESHOLD,
    },
    output: {
      decision,
      missingRequiredFields,
      isConfidenceHigh,
      hasEscalationTriggerNote,
      riskNotes,
    },
    reasoning: routingReason,
  };

  return {
    decision,
    trajectory: [event],
  };
}
