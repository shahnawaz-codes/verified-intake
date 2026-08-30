import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const dbPath = path.join(process.cwd(), "data", "mock_crm.db");

// Ensure data directory exists
const dataDir = path.dirname(dbPath);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db = new Database(dbPath);

// Enable WAL mode for better concurrency
db.pragma("journal_mode = WAL");

// Initialize tables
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

export interface CRMContact {
  id: string;
  email_id: string;
  contact_name: string;
  contact_email: string;
  role_of_interest?: string;
  source?: string;
  next_action?: string;
  overall_confidence: number;
  committed_at?: string;
}

export interface EscalationItem {
  id: string;
  email_id: string;
  raw_text: string;
  contact_name?: string;
  contact_email?: string;
  role_of_interest?: string;
  source?: string;
  next_action?: string;
  overall_confidence: number;
  field_confidence: string; // JSON string
  verification_notes: string; // JSON string
  status: "pending" | "approved" | "corrected";
  created_at?: string;
}

export interface TrajectoryRow {
  id?: number;
  email_id: string;
  node: string;
  timestamp: string;
  input: string;
  output: string;
  reasoning?: string;
}

// Database Helper Functions
export const crmDb = {
  // Commit record directly to CRM
  saveContact: (contact: Omit<CRMContact, "committed_at">) => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO crm_contacts (id, email_id, contact_name, contact_email, role_of_interest, source, next_action, overall_confidence)
      VALUES (@id, @email_id, @contact_name, @contact_email, @role_of_interest, @source, @next_action, @overall_confidence)
    `);
    return stmt.run(contact);
  },

  // Save to escalation queue
  addEscalation: (item: Omit<EscalationItem, "created_at" | "status"> & { status?: string }) => {
    const stmt = db.prepare(`
      INSERT OR REPLACE INTO escalation_queue 
      (id, email_id, raw_text, contact_name, contact_email, role_of_interest, source, next_action, overall_confidence, field_confidence, verification_notes, status)
      VALUES (@id, @email_id, @raw_text, @contact_name, @contact_email, @role_of_interest, @source, @next_action, @overall_confidence, @field_confidence, @verification_notes, @status)
    `);
    return stmt.run({ status: "pending", ...item });
  },

  // Log trajectory step
  logTrajectory: (trajectory: TrajectoryRow) => {
    const stmt = db.prepare(`
      INSERT INTO trajectories (email_id, node, timestamp, input, output, reasoning)
      VALUES (@email_id, @node, @timestamp, @input, @output, @reasoning)
    `);
    return stmt.run(trajectory);
  },

  // Fetch all CRM contacts
  getContacts: (): CRMContact[] => {
    return db.prepare("SELECT * FROM crm_contacts ORDER BY committed_at DESC").all() as CRMContact[];
  },

  // Fetch escalation queue items
  getEscalations: (): EscalationItem[] => {
    return db.prepare("SELECT * FROM escalation_queue ORDER BY created_at DESC").all() as EscalationItem[];
  },

  // Update escalation item status (e.g. approved / corrected)
  updateEscalationStatus: (id: string, status: "approved" | "corrected", updatedFields?: Partial<CRMContact>) => {
    if (updatedFields) {
      const stmt = db.prepare(`
        UPDATE escalation_queue
        SET status = ?, contact_name = COALESCE(?, contact_name), contact_email = COALESCE(?, contact_email),
            role_of_interest = COALESCE(?, role_of_interest), next_action = COALESCE(?, next_action)
        WHERE id = ?
      `);
      stmt.run(status, updatedFields.contact_name, updatedFields.contact_email, updatedFields.role_of_interest, updatedFields.next_action, id);
    } else {
      db.prepare("UPDATE escalation_queue SET status = ? WHERE id = ?").run(status, id);
    }
  },

  // Clear mock DB data for re-eval clean runs
  clearAll: () => {
    db.exec(`
      DELETE FROM crm_contacts;
      DELETE FROM escalation_queue;
      DELETE FROM trajectories;
    `);
  }
};
