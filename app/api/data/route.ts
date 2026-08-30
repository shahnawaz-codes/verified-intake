import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";

export async function GET() {
  try {
    const rootDir = process.cwd();
    const dataDir = path.join(rootDir, "data");
    const resultsDir = path.join(rootDir, "results");
    const trajectoriesDir = path.join(rootDir, "trajectories");

    // Read emails.json
    const emailsPath = path.join(dataDir, "emails.json");
    const emails = fs.existsSync(emailsPath) ? JSON.parse(fs.readFileSync(emailsPath, "utf-8")) : [];

    // Read results.json
    const resultsPath = path.join(resultsDir, "results.json");
    const results = fs.existsSync(resultsPath) ? JSON.parse(fs.readFileSync(resultsPath, "utf-8")) : null;

    // Read baseline_raw.json
    const baselineRawPath = path.join(resultsDir, "baseline_raw.json");
    const baselineRaw = fs.existsSync(baselineRawPath) ? JSON.parse(fs.readFileSync(baselineRawPath, "utf-8")) : [];

    // Read agent_raw.json
    const agentRawPath = path.join(resultsDir, "agent_raw.json");
    const agentRaw = fs.existsSync(agentRawPath) ? JSON.parse(fs.readFileSync(agentRawPath, "utf-8")) : [];

    // Read trajectory files per email
    const trajectories: Record<string, any[]> = {};
    if (fs.existsSync(trajectoriesDir)) {
      const files = fs.readdirSync(trajectoriesDir).filter(f => f.endsWith(".json"));
      for (const file of files) {
        const emailId = file.replace(".json", "");
        const filePath = path.join(trajectoriesDir, file);
        try {
          trajectories[emailId] = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        } catch {
          trajectories[emailId] = [];
        }
      }
    }

    // Read SQLite tables if db exists
    let crmContacts: any[] = [];
    let escalations: any[] = [];
    const dbPath = path.join(dataDir, "mock_crm.db");
    if (fs.existsSync(dbPath)) {
      try {
        const db = new Database(dbPath);
        crmContacts = db.prepare("SELECT * FROM crm_contacts").all();
        escalations = db.prepare("SELECT * FROM escalation_queue").all();
        db.close();
      } catch (err) {
        console.error("SQLite read error:", err);
      }
    }

    // Detect actual LLM model string from environment
    let activeModel = "gemini-3.5-flash-lite";
    let providerName = "Google Gemini";
    if (process.env.ANTHROPIC_API_KEY) {
      providerName = "Anthropic Claude";
      activeModel = "claude-3-5-haiku-20241022";
    } else if (process.env.OPENAI_API_KEY) {
      providerName = "OpenAI";
      activeModel = "gpt-4o-mini";
    }

    return NextResponse.json({
      emails,
      results,
      baselineRaw,
      agentRaw,
      trajectories,
      crmContacts,
      escalations,
      activeModelInfo: {
        provider: providerName,
        model: activeModel,
        fullString: `${providerName} (${activeModel})`
      }
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
