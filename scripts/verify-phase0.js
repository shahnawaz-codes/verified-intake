const fs = require('fs');
const path = require('path');

console.log("=== PHASE 0 DATASET & DB VERIFICATION ===");

// 1. Verify emails.json
const emailsPath = path.join(__dirname, '..', 'data', 'emails.json');
if (!fs.existsSync(emailsPath)) {
  console.error("FAIL: /data/emails.json missing!");
  process.exit(1);
}

const emails = JSON.parse(fs.readFileSync(emailsPath, 'utf-8'));
console.log(`✓ Loaded ${emails.length} email cases from /data/emails.json`);

// 2. Audit dataset breakdown
const tagCounts = {};
let cleanCount = 0;
let escalateCount = 0;

emails.forEach((item, idx) => {
  if (!item.id || !item.rawText || !item.groundTruth) {
    console.error(`FAIL: Email case index ${idx} missing required EmailCase properties`);
    process.exit(1);
  }
  if (item.groundTruth.shouldEscalate) {
    escalateCount++;
  } else {
    cleanCount++;
  }
  item.tags.forEach(tag => {
    tagCounts[tag] = (tagCounts[tag] || 0) + 1;
  });
});

console.log(`✓ Dataset Breakdown: ${cleanCount} Clean (auto-commit), ${escalateCount} Edge/Escalation cases`);
console.log("✓ Tags summary:", JSON.stringify(tagCounts));

// 3. Test SQLite initialization via better-sqlite3
try {
  const Database = require('better-sqlite3');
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

  console.log("✓ SQLite DB successfully created/verified with tables: crm_contacts, escalation_queue, trajectories");
  db.close();
} catch (err) {
  console.error("FAIL: SQLite test failed:", err.message);
  process.exit(1);
}

console.log("=== PHASE 0 VERIFICATION SUCCESSFUL ===");
