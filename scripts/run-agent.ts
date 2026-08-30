import fs from "fs";
import path from "path";
import { buildAgentGraph } from "../lib/agent/graph";
import { saveTrajectory, TrajectoryEvent } from "../lib/trajectory";
import { crmDb } from "../lib/db";

export interface AgentRunResult {
  emailId: string;
  rawText: string;
  extractedFields: any;
  fieldConfidence: Record<string, number>;
  overallConfidence: number;
  verificationNotes: string[];
  decision: "auto_commit" | "escalate";
  trajectory: TrajectoryEvent[];
  timestamp: string;
}

export async function runAgentPipeline() {
  console.log("=== RUNNING PHASE 2 LANGGRAPH AGENT PIPELINE ===");

  const emailsPath = path.join(process.cwd(), "data", "emails.json");
  const emails = JSON.parse(fs.readFileSync(emailsPath, "utf-8"));

  // Reset database for clean eval run
  crmDb.clearAll();
  console.log("✓ Reset mock CRM database tables for clean run.");

  const app = buildAgentGraph();
  const results: AgentRunResult[] = [];

  for (const item of emails) {
    console.log(`\n----------------------------------------`);
    console.log(`Processing Agent Execution for ${item.id}...`);

    const initialState = {
      emailId: item.id,
      emailRaw: item.rawText,
      extractedFields: {},
      fieldConfidence: {},
      overallConfidence: 0,
      verificationNotes: [],
      decision: "escalate" as const,
      trajectory: [],
    };

    const finalState = await app.invoke(initialState);

    // Save trajectory events to /trajectories/{emailId}.json AND SQLite DB
    saveTrajectory(item.id, finalState.trajectory);

    const result: AgentRunResult = {
      emailId: item.id,
      rawText: item.rawText,
      extractedFields: finalState.extractedFields,
      fieldConfidence: finalState.fieldConfidence,
      overallConfidence: finalState.overallConfidence,
      verificationNotes: finalState.verificationNotes,
      decision: finalState.decision,
      trajectory: finalState.trajectory,
      timestamp: new Date().toISOString(),
    };

    results.push(result);

    console.log(`  Decision: ${finalState.decision.toUpperCase()} | Overall Confidence: ${finalState.overallConfidence.toFixed(2)}`);
    console.log(`  Extracted Name: "${finalState.extractedFields.contactName || ""}" | Email: "${finalState.extractedFields.contactEmail || ""}"`);
    console.log(`  Verification Notes (${finalState.verificationNotes.length}):`);
    finalState.verificationNotes.forEach((note: string) => console.log(`    - ${note}`));
  }

  // Save aggregate raw agent output to /results/agent_raw.json
  const resultsDir = path.join(process.cwd(), "results");
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const outputPath = path.join(resultsDir, "agent_raw.json");
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), "utf-8");

  console.log(`\n========================================`);
  console.log(`✓ Completed Agent Execution across all ${results.length} cases.`);
  console.log(`✓ Trajectory JSON files written to /trajectories/{emailId}.json.`);
  console.log(`✓ Raw aggregate output written to ${outputPath}.`);
  console.log(`✓ CRM Contacts in DB: ${crmDb.getContacts().length} | Escalation Queue items in DB: ${crmDb.getEscalations().length}`);
  console.log(`========================================\n`);

  return results;
}

if (require.main === module) {
  runAgentPipeline().catch((err) => {
    console.error("Agent pipeline execution failed:", err);
    process.exit(1);
  });
}
