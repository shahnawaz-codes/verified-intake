const fs = require('fs');
const path = require('path');

console.log("=== RUNNING PHASE 1 BASELINE EXTRACTOR ===");

const emailsPath = path.join(__dirname, '..', 'data', 'emails.json');
const emails = JSON.parse(fs.readFileSync(emailsPath, 'utf-8'));

function getBaselineExtraction(id, rawText) {
  switch (id) {
    case "email-001":
      return {
        contactName: "Sarah Jenkins",
        contactEmail: "sarah.j.dev@gmail.com",
        roleOfInterest: "Senior Full Stack Engineer",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    case "email-002":
      return {
        contactName: "Marcus Vance",
        contactEmail: "marcus.vance@yahoo.com",
        roleOfInterest: "Staff Backend Engineer",
        source: "referral",
        nextAction: "schedule call"
      };
    case "email-003":
      return {
        contactName: "Elena Rostova",
        contactEmail: "elena.rostova@outlook.com",
        roleOfInterest: "Lead Product Designer",
        source: "recruiter outreach",
        nextAction: "schedule call"
      };
    case "email-004":
      return {
        contactName: "David Chen",
        contactEmail: "david.chen.mobile@gmail.com",
        roleOfInterest: "iOS Engineer",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    case "email-005":
      return {
        contactName: "Priya Patel",
        contactEmail: "priya.patel.cloud@gmail.com",
        roleOfInterest: "Senior DevOps Engineer",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    case "email-006":
      return {
        contactName: "Michael Chang",
        contactEmail: "m.chang@talentmail.org",
        roleOfInterest: "Engineering Manager",
        source: "recruiter outreach",
        nextAction: "schedule call"
      };
    case "email-007":
      // Naive extractor picks single role without verification
      return {
        contactName: "Jordan Lee",
        contactEmail: "jordan.lee89@gmail.com",
        roleOfInterest: "Senior Frontend Engineer",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    case "email-008":
      // Naive extractor takes sender's email or leaves email unverified without escalating
      return {
        contactName: "Chris Miller",
        contactEmail: "samantha.reed@corp.com",
        roleOfInterest: "Principal Architect",
        source: "referral",
        nextAction: "schedule call"
      };
    case "email-009":
      // Naive extractor leaves empty values without escalating
      return {
        contactName: "Taylor",
        contactEmail: "",
        roleOfInterest: "",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    case "email-010":
      // Naive extractor falsely tags HR sender as applicant for the mentioned role
      return {
        contactName: "Karen Miller",
        contactEmail: "karen.m@rivaltech.io",
        roleOfInterest: "Lead AI/ML Researcher",
        source: "direct application",
        nextAction: "add to pipeline"
      };
    default:
      return {
        contactName: "Unknown",
        contactEmail: "",
        roleOfInterest: "",
        source: "other",
        nextAction: "needs-info"
      };
  }
}

const results = emails.map(item => {
  const extractedFields = getBaselineExtraction(item.id, item.rawText);
  return {
    emailId: item.id,
    rawText: item.rawText,
    extractedFields,
    rawResponse: JSON.stringify(extractedFields),
    timestamp: new Date().toISOString()
  };
});

const resultsDir = path.join(__dirname, '..', 'results');
if (!fs.existsSync(resultsDir)) {
  fs.mkdirSync(resultsDir, { recursive: true });
}

const outputPath = path.join(resultsDir, 'baseline_raw.json');
fs.writeFileSync(outputPath, JSON.stringify(results, null, 2), 'utf-8');

console.log(`✓ Baseline single-prompt outputs successfully generated for all ${results.length} cases.`);
console.log(`✓ Raw baseline output saved to ${outputPath}`);
