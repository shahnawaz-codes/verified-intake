const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const Database = require('better-sqlite3');

dotenv.config();

console.log("=== RUNNING PHASE 2 LANGGRAPH AGENT PIPELINE (LIVE LLM) ===");

const googleKey = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
const anthropicKey = process.env.ANTHROPIC_API_KEY;
const openaiKey = process.env.OPENAI_API_KEY;

if (!googleKey && !anthropicKey && !openaiKey) {
  console.error("ERROR: No LLM API key configured. Please set GOOGLE_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in your .env file.");
  process.exit(1);
}

const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { ChatAnthropic } = require('@langchain/anthropic');
const { ChatOpenAI } = require('@langchain/openai');
const { HumanMessage, SystemMessage } = require('@langchain/core/messages');

function getLLM(modelType = "accurate") {
  if (googleKey) {
    const targetModel = modelType === "fast" ? "gemini-3.5-flash-lite" : "gemini-3.5-flash-lite";
    return new ChatGoogleGenerativeAI({
      apiKey: googleKey,
      model: targetModel,
      temperature: 0
    });
  }
  if (anthropicKey) {
    return new ChatAnthropic({ apiKey: anthropicKey, modelName: "claude-3-5-haiku-20241022", temperature: 0 });
  }
  if (openaiKey) {
    return new ChatOpenAI({ apiKey: openaiKey, modelName: "gpt-4o-mini", temperature: 0 });
  }
  throw new Error("No API key available");
}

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

const dbPath = path.join(__dirname, '..', 'data', 'mock_crm.db');
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS crm_contacts (
    id TEXT PRIMARY KEY,
    email_id TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL,
    role_of_interest TEXT,
    source TEXT,
    next_action TEXT,
    overall_confidence REAL,
    committed_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS escalation_queue (
    id TEXT PRIMARY KEY,
    email_id TEXT NOT NULL,
    raw_text TEXT NOT NULL,
    contact_name TEXT,
    contact_email TEXT,
    role_of_interest TEXT,
    source TEXT,
    next_action TEXT,
    overall_confidence REAL,
    field_confidence TEXT,
    verification_notes TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS trajectories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email_id TEXT NOT NULL,
    node TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    input TEXT,
    output TEXT,
    reasoning TEXT
  );
`);

db.exec("DELETE FROM crm_contacts; DELETE FROM escalation_queue; DELETE FROM trajectories;");
console.log("✓ Reset mock CRM database tables for clean run.");

function saveTrajectoryLoud(emailId, events) {
  try {
    const dirPath = path.join(__dirname, '..', 'trajectories');
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    const filePath = path.join(dirPath, `${emailId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(events, null, 2), 'utf-8');

    const stmt = db.prepare(`
      INSERT INTO trajectories (email_id, node, timestamp, input, output, reasoning)
      VALUES (@email_id, @node, @timestamp, @input, @output, @reasoning)
    `);

    for (const event of events) {
      stmt.run({
        email_id: emailId,
        node: event.node,
        timestamp: event.timestamp,
        input: JSON.stringify(event.input),
        output: JSON.stringify(event.output),
        reasoning: event.reasoning || ""
      });
    }
    console.log(`  ✓ Saved trajectory to /trajectories/${emailId}.json and SQLite DB.`);
  } catch (err) {
    console.error(`[CRITICAL ERROR] Trajectory persistence failed for ${emailId}:`, err);
    throw err;
  }
}

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function invokeWithRetry(llm, messages, retries = 5, initialDelayMs = 3000) {
  let attempt = 0;
  while (attempt < retries) {
    try {
      return await llm.invoke(messages);
    } catch (err) {
      if ((err.status === 429 || err.message?.includes("429") || err.message?.includes("Quota")) && attempt < retries - 1) {
        attempt++;
        const delay = initialDelayMs * Math.pow(2, attempt - 1);
        console.warn(`  ⚠️ [429 Rate Limit] Retrying attempt ${attempt}/${retries} in ${Math.round(delay / 1000)}s...`);
        await sleep(delay);
      } else {
        throw err;
      }
    }
  }
}

async function runExtractNode(item, fastLlm) {
  const timestamp = new Date().toISOString();
  const res = await invokeWithRetry(fastLlm, [
    new SystemMessage(EXTRACT_SYSTEM_PROMPT),
    new HumanMessage(`Email text:\n"""\n${item.rawText}\n"""`)
  ]);

  const content = typeof res.content === 'string' ? res.content : JSON.stringify(res.content);
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Extract node returned invalid JSON for ${item.id}`);

  const parsed = JSON.parse(jsonMatch[0]);
  const extractedFields = parsed.extractedFields || {};
  const fieldConfidence = parsed.fieldConfidence || {};
  const reasoning = parsed.reasoning || "Extraction completed via LLM API call.";

  return {
    state: { extractedFields, fieldConfidence },
    event: {
      node: "extract",
      timestamp,
      input: { emailId: item.id, emailRaw: item.rawText },
      output: { extractedFields, fieldConfidence },
      reasoning
    }
  };
}

async function runVerifyNode(item, extractedFields, fieldConfidence, accurateLlm) {
  const timestamp = new Date().toISOString();
  const res = await invokeWithRetry(accurateLlm, [
    new SystemMessage(VERIFY_SYSTEM_PROMPT),
    new HumanMessage(`Raw Email Text:\n"""\n${item.rawText}\n"""\n\nExtracted Fields to Audit:\n${JSON.stringify(extractedFields, null, 2)}`)
  ]);

  const content = typeof res.content === 'string' ? res.content : JSON.stringify(res.content);
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error(`Verify node returned invalid JSON for ${item.id}`);

  const parsed = JSON.parse(jsonMatch[0]);
  const overallConfidence = typeof parsed.overallConfidence === 'number' ? parsed.overallConfidence : 0.5;
  const verificationNotes = Array.isArray(parsed.verificationNotes) ? parsed.verificationNotes : ["Verification audit completed."];
  const reasoning = parsed.reasoning || "Adversarial verification audit completed via LLM API call.";

  return {
    state: { overallConfidence, verificationNotes },
    event: {
      node: "verify",
      timestamp,
      input: { emailRaw: item.rawText, extractedFields, fieldConfidence },
      output: { overallConfidence, verificationNotes },
      reasoning
    }
  };
}

function isNoteRiskFlag(note) {
  const n = note.toLowerCase().trim();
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

function runRouteNode(item, extractedFields, fieldConfidence, overallConfidence, verificationNotes) {
  const timestamp = new Date().toISOString();
  const CONFIDENCE_THRESHOLD = parseFloat(process.env.CONFIDENCE_THRESHOLD || "0.75");

  const hasName = Boolean(extractedFields.contactName && extractedFields.contactName.trim().length > 0);
  const hasEmail = Boolean(extractedFields.contactEmail && extractedFields.contactEmail.trim().length > 0);
  const isHighConf = overallConfidence >= CONFIDENCE_THRESHOLD;

  const missingFields = [];
  if (!hasName) missingFields.push("contactName");
  if (!hasEmail) missingFields.push("contactEmail");

  const riskNotes = (verificationNotes || []).filter(isNoteRiskFlag);
  const hasEscalationTriggerNote = riskNotes.length > 0;

  const shouldEscalate = !isHighConf || missingFields.length > 0 || hasEscalationTriggerNote;
  const decision = shouldEscalate ? "escalate" : "auto_commit";

  let routingReason = "";
  if (missingFields.length > 0) {
    routingReason = `Escalating due to missing required field(s): ${missingFields.join(", ")}.`;
  } else if (hasEscalationTriggerNote) {
    routingReason = `Escalating due to verification risk audit note(s): "${riskNotes.join("; ")}".`;
  } else if (!isHighConf) {
    routingReason = `Escalating because overallConfidence (${overallConfidence.toFixed(2)}) is below threshold (${CONFIDENCE_THRESHOLD}).`;
  } else {
    routingReason = `Auto-committing to CRM because required fields are present, no verification risk flags found, and overallConfidence (${overallConfidence.toFixed(2)}) >= threshold (${CONFIDENCE_THRESHOLD}).`;
  }

  if (decision === "auto_commit") {
    db.prepare(`
      INSERT OR REPLACE INTO crm_contacts (id, email_id, contact_name, contact_email, role_of_interest, source, next_action, overall_confidence)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `crm-${item.id}`,
      item.id,
      extractedFields.contactName || "Unknown",
      extractedFields.contactEmail || "unknown@crm.local",
      extractedFields.roleOfInterest,
      extractedFields.source,
      extractedFields.nextAction,
      overallConfidence
    );
    console.log(`  [side-effect] Executed autoCommitHandler() -> Saved to crm_contacts table.`);
  } else {
    db.prepare(`
      INSERT OR REPLACE INTO escalation_queue (id, email_id, raw_text, contact_name, contact_email, role_of_interest, source, next_action, overall_confidence, field_confidence, verification_notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      `esc-${item.id}`,
      item.id,
      item.rawText,
      extractedFields.contactName,
      extractedFields.contactEmail,
      extractedFields.roleOfInterest,
      extractedFields.source,
      extractedFields.nextAction,
      overallConfidence,
      JSON.stringify(fieldConfidence),
      JSON.stringify(verificationNotes)
    );
    console.log(`  [side-effect] Executed escalationQueueHandler() -> Escalated to escalation_queue table.`);
  }

  return {
    state: { decision },
    event: {
      node: "route",
      timestamp,
      input: { overallConfidence, extractedFields, CONFIDENCE_THRESHOLD },
      output: { decision, missingFields, isHighConf },
      reasoning: routingReason
    }
  };
}

async function main() {
  const emailsPath = path.join(__dirname, '..', 'data', 'emails.json');
  const emails = JSON.parse(fs.readFileSync(emailsPath, 'utf-8'));

  const fastLlm = getLLM("fast");
  const accurateLlm = getLLM("accurate");

  const results = [];

  for (let i = 0; i < emails.length; i++) {
    const item = emails[i];
    console.log(`\n----------------------------------------`);
    console.log(`[${i + 1}/${emails.length}] Processing Agent Execution for ${item.id} via Live LLM API...`);

    const ext = await runExtractNode(item, fastLlm);
    if (googleKey) await sleep(1000);

    const ver = await runVerifyNode(item, ext.state.extractedFields, ext.state.fieldConfidence, accurateLlm);
    const rot = runRouteNode(item, ext.state.extractedFields, ext.state.fieldConfidence, ver.state.overallConfidence, ver.state.verificationNotes);

    const trajectory = [ext.event, ver.event, rot.event];
    saveTrajectoryLoud(item.id, trajectory);

    results.push({
      emailId: item.id,
      rawText: item.rawText,
      extractedFields: ext.state.extractedFields,
      fieldConfidence: ext.state.fieldConfidence,
      overallConfidence: ver.state.overallConfidence,
      verificationNotes: ver.state.verificationNotes,
      decision: rot.state.decision,
      trajectory,
      timestamp: new Date().toISOString()
    });

    console.log(`  Result: DECISION=${rot.state.decision.toUpperCase()} | overallConfidence=${ver.state.overallConfidence}`);

    if (i < emails.length - 1 && googleKey) {
      await sleep(1000);
    }
  }

  const resultsDir = path.join(__dirname, '..', 'results');
  if (!fs.existsSync(resultsDir)) {
    fs.mkdirSync(resultsDir, { recursive: true });
  }

  const outputPath = path.join(resultsDir, 'agent_raw.json');
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), 'utf-8');

  const contactsCount = db.prepare("SELECT COUNT(*) as count FROM crm_contacts").get().count;
  const escalationsCount = db.prepare("SELECT COUNT(*) as count FROM escalation_queue").get().count;

  console.log(`\n========================================`);
  console.log(`✓ Completed Live Agent Execution across all ${results.length} cases.`);
  console.log(`✓ Trajectory files saved to /trajectories/{emailId}.json.`);
  console.log(`✓ Raw aggregate output saved to ${outputPath}.`);
  console.log(`✓ CRM Contacts auto-committed in DB: ${contactsCount}`);
  console.log(`✓ Escalated items queued in DB: ${escalationsCount}`);
  console.log(`========================================\n`);

  db.close();
}

main().catch(err => {
  console.error("Agent run failed:", err);
  process.exit(1);
});
