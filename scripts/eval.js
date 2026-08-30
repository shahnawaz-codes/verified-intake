const fs = require('fs');
const path = require('path');

console.log("=== RUNNING PHASE 3 EVALUATION HARNESS ===");

const dataDir = path.join(__dirname, '..', 'data');
const resultsDir = path.join(__dirname, '..', 'results');

const emailsPath = path.join(dataDir, 'emails.json');
const baselinePath = path.join(resultsDir, 'baseline_raw.json');
const agentPath = path.join(resultsDir, 'agent_raw.json');

if (!fs.existsSync(emailsPath)) {
  console.error(`[ERROR] Missing ${emailsPath}`);
  process.exit(1);
}
if (!fs.existsSync(baselinePath)) {
  console.error(`[ERROR] Missing ${baselinePath}. Please run Phase 1 baseline first.`);
  process.exit(1);
}
if (!fs.existsSync(agentPath)) {
  console.error(`[ERROR] Missing ${agentPath}. Please run Phase 2 agent pipeline first.`);
  process.exit(1);
}

const emails = JSON.parse(fs.readFileSync(emailsPath, 'utf-8'));
const baselineResults = JSON.parse(fs.readFileSync(baselinePath, 'utf-8'));
const agentResults = JSON.parse(fs.readFileSync(agentPath, 'utf-8'));

const baselineMap = new Map(baselineResults.map(r => [r.emailId, r]));
const agentMap = new Map(agentResults.map(r => [r.emailId, r]));

function normalizeStr(str) {
  if (!str) return "";
  return String(str).toLowerCase().trim().replace(/[^a-z0-9\s]/g, "");
}

function isFieldMatch(fieldKey, extractedVal, groundTruthVal) {
  const normExtracted = normalizeStr(extractedVal);
  const normTruth = normalizeStr(groundTruthVal);

  if (normTruth === "" && normExtracted === "") return true;
  if (normTruth === "" && normExtracted !== "") return false;
  if (normTruth !== "" && normExtracted === "") return false;

  if (normExtracted === normTruth) return true;
  if (normExtracted.includes(normTruth) || normTruth.includes(normExtracted)) return true;

  if (fieldKey === "roleOfInterest") {
    const truthParts = normTruth.split(" ");
    const matchCount = truthParts.filter(part => normExtracted.includes(part)).length;
    return matchCount >= Math.min(2, truthParts.length);
  }

  return false;
}

let totalFields = 0;
let baselineCorrectFields = 0;
let agentCorrectFields = 0;

let tp = 0;
let fp = 0;
let tn = 0;
let fn = 0;

const perCaseDetails = [];

for (const item of emails) {
  const bResult = baselineMap.get(item.id);
  const aResult = agentMap.get(item.id);

  const bFields = bResult ? bResult.extractedFields || {} : {};
  const aFields = aResult ? aResult.extractedFields || {} : {};
  const aDecision = aResult ? aResult.decision : "auto_commit";

  const gt = item.groundTruth;
  const fieldsToScore = ["contactName", "contactEmail", "roleOfInterest", "source", "nextAction"];

  let bCaseMatchCount = 0;
  let aCaseMatchCount = 0;

  for (const key of fieldsToScore) {
    totalFields++;

    const bMatch = isFieldMatch(key, bFields[key], gt[key]);
    if (bMatch) {
      baselineCorrectFields++;
      bCaseMatchCount++;
    }

    const aMatch = isFieldMatch(key, aFields[key], gt[key]);
    if (aMatch) {
      agentCorrectFields++;
      aCaseMatchCount++;
    }
  }

  const agentEscalated = aDecision === "escalate";
  const actualShouldEscalate = gt.shouldEscalate;

  if (actualShouldEscalate && agentEscalated) tp++;
  else if (!actualShouldEscalate && agentEscalated) fp++;
  else if (!actualShouldEscalate && !agentEscalated) tn++;
  else if (actualShouldEscalate && !agentEscalated) fn++;

  perCaseDetails.push({
    emailId: item.id,
    shouldEscalate: gt.shouldEscalate,
    baselineExtracted: bFields,
    baselineFieldMatchCount: bCaseMatchCount,
    agentExtracted: aFields,
    agentDecision: aDecision,
    agentFieldMatchCount: aCaseMatchCount,
    agentEscalationCorrect: (actualShouldEscalate && agentEscalated) || (!actualShouldEscalate && !agentEscalated)
  });
}

const baselineAcc = (baselineCorrectFields / totalFields) * 100;
const agentAcc = (agentCorrectFields / totalFields) * 100;

const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 0;
const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 0;
const f1 = precision + recall > 0 ? (2 * (precision / 100) * (recall / 100)) / ((precision / 100) + (recall / 100)) : 0;

const summary = {
  timestamp: new Date().toISOString(),
  totalCases: emails.length,
  totalFieldsScored: totalFields,
  baseline: {
    correctFields: baselineCorrectFields,
    fieldAccuracyPercent: parseFloat(baselineAcc.toFixed(1)),
    escalationPrecision: "N/A",
    escalationRecall: "N/A",
    escalationF1: "N/A"
  },
  agent: {
    correctFields: agentCorrectFields,
    fieldAccuracyPercent: parseFloat(agentAcc.toFixed(1)),
    escalationPrecision: parseFloat(precision.toFixed(1)),
    escalationRecall: parseFloat(recall.toFixed(1)),
    escalationF1: parseFloat(f1.toFixed(3)),
    tp,
    fp,
    tn,
    fn
  },
  comparison: {
    accuracyImprovementPoints: parseFloat((agentAcc - baselineAcc).toFixed(1)),
    keyTakeaway: `Agent ${agentAcc >= baselineAcc ? "beat" : "trailed"} baseline by ${agentAcc >= baselineAcc ? "+" : ""}${(agentAcc - baselineAcc).toFixed(1)} percentage points on field accuracy, achieving ${precision.toFixed(1)}% precision and ${recall.toFixed(1)}% recall (F1: ${f1.toFixed(3)}) on human escalation routing.`
  },
  perCaseDetails
};

const outputPath = path.join(resultsDir, 'results.json');
fs.writeFileSync(outputPath, JSON.stringify(summary, null, 2), 'utf-8');

console.log("\n=========================================================================================");
console.log("                        EVALUATION HARNESS COMPARISON RESULTS                             ");
console.log("=========================================================================================");
console.log(`Total Emails Tested: ${emails.length} | Total Fields Evaluated: ${totalFields}`);
console.log("-----------------------------------------------------------------------------------------");
console.log("| Metric                             | Baseline (Single-Prompt) | Agent (3-Node Graph)  |");
console.log("-----------------------------------------------------------------------------------------");
console.log(`| Field-Level Accuracy               | ${summary.baseline.fieldAccuracyPercent.toFixed(1).padEnd(24)} | ${(summary.agent.fieldAccuracyPercent.toFixed(1) + "%").padEnd(21)} |`);
console.log(`| Correct / Total Fields             | ${`${baselineCorrectFields}/${totalFields}`.padEnd(24)} | ${`${agentCorrectFields}/${totalFields}`.padEnd(21)} |`);
console.log(`| Escalation Precision               | N/A                      | ${(summary.agent.escalationPrecision.toFixed(1) + "%").padEnd(21)} |`);
console.log(`| Escalation Recall                  | N/A                      | ${(summary.agent.escalationRecall.toFixed(1) + "%").padEnd(21)} |`);
console.log(`| Escalation F1-Score                | N/A                      | ${summary.agent.escalationF1.toFixed(3).padEnd(21)} |`);
console.log("-----------------------------------------------------------------------------------------");
console.log(`Agent Correct Escalations (TP+TN): ${tp + tn} / ${emails.length} (${(((tp + tn) / emails.length) * 100).toFixed(1)}%)`);
console.log(`Key Insight: ${summary.comparison.keyTakeaway}`);
console.log(`✓ Scored evaluation saved to ${outputPath}\n`);
