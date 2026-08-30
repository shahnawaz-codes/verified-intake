import fs from "fs";
import path from "path";
import { crmDb, TrajectoryRow } from "./db";

export interface TrajectoryEvent {
  node: string;
  timestamp: string;
  input: unknown;
  output: unknown;
  reasoning?: string;
}

/**
 * Saves trajectory events both to /trajectories/{emailId}.json and SQLite db.
 * Enforces loud failure handling (throws error if either operation fails).
 */
export function saveTrajectory(emailId: string, events: TrajectoryEvent[]): void {
  try {
    // 1. Write file to /trajectories/{emailId}.json
    const dirPath = path.join(process.cwd(), "trajectories");
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    const filePath = path.join(dirPath, `${emailId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(events, null, 2), "utf-8");

    // 2. Persist in SQLite DB
    for (const event of events) {
      const row: TrajectoryRow = {
        email_id: emailId,
        node: event.node,
        timestamp: event.timestamp,
        input: JSON.stringify(event.input),
        output: JSON.stringify(event.output),
        reasoning: event.reasoning || "",
      };
      crmDb.logTrajectory(row);
    }
    console.log(`✓ Trajectory successfully saved for ${emailId} (${events.length} events logged to JSON & SQLite).`);
  } catch (error) {
    console.error(`[CRITICAL ERROR] Trajectory persistence failed for emailId=${emailId}:`, error);
    throw new Error(
      `Failed to save trajectory for ${emailId}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}
