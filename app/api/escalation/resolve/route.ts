import { NextResponse } from "next/server";
import path from "path";
import Database from "better-sqlite3";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { id, action, correctedFields } = body;

    const dbPath = path.join(process.cwd(), "data", "mock_crm.db");
    const db = new Database(dbPath);

    // Update escalation item status
    db.prepare(`UPDATE escalation_queue SET status = ? WHERE id = ?`).run(action === "approve" ? "approved" : "corrected", id);

    // If approved/corrected, insert into crm_contacts
    const escItem: any = db.prepare(`SELECT * FROM escalation_queue WHERE id = ?`).get(id);
    if (escItem) {
      const name = correctedFields?.contactName || escItem.contact_name || "Unknown Candidate";
      const email = correctedFields?.contactEmail || escItem.contact_email || "unknown@crm.local";
      const role = correctedFields?.roleOfInterest || escItem.role_of_interest || "Unspecified";
      const source = correctedFields?.source || escItem.source || "Other";
      const nextAction = correctedFields?.nextAction || escItem.next_action || "add to pipeline";

      db.prepare(`
        INSERT OR REPLACE INTO crm_contacts (id, email_id, contact_name, contact_email, role_of_interest, source, next_action, overall_confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `crm-${escItem.email_id}`,
        escItem.email_id,
        name,
        email,
        role,
        source,
        nextAction,
        escItem.overall_confidence || 1.0
      );
    }

    db.close();
    return NextResponse.json({ success: true, id, status: action === "approve" ? "approved" : "corrected" });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
