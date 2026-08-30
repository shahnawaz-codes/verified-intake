import fs from "fs";
import path from "path";
import { crmDb } from "../lib/db";

async function main() {
  console.log("Initializing SQLite database & verifying emails.json...");

  const emailsPath = path.join(process.cwd(), "data", "emails.json");
  if (!fs.existsSync(emailsPath)) {
    throw new Error(`emails.json not found at ${emailsPath}`);
  }

  const emailsContent = fs.readFileSync(emailsPath, "utf-8");
  const emails = JSON.parse(emailsContent);

  console.log(`Successfully loaded ${emails.length} email cases from /data/emails.json.`);
  
  // Test clear and query tables
  crmDb.clearAll();
  const contacts = crmDb.getContacts();
  const escalations = crmDb.getEscalations();

  console.log(`Database tables ready. CRM Contacts count: ${contacts.length}, Escalation Queue count: ${escalations.length}`);
}

main().catch((err) => {
  console.error("Initialization error:", err);
  process.exit(1);
});
