"use client";

import { useState } from "react";

interface LiveTrajectoryViewProps {
  emails: any[];
  trajectories: Record<string, any[]>;
  agentRaw: any[];
}

export default function LiveTrajectoryView({ emails, trajectories, agentRaw }: LiveTrajectoryViewProps) {
  const [selectedEmailId, setSelectedEmailId] = useState<string>(emails[0]?.id || "email-001");

  const currentEmail = emails.find(e => e.id === selectedEmailId) || emails[0];
  const trajectoryEvents = trajectories[selectedEmailId] || [];
  const currentAgentRun = agentRaw.find(a => a.emailId === selectedEmailId);

  const extractEvent = trajectoryEvents.find(e => e.node === "extract");
  const verifyEvent = trajectoryEvents.find(e => e.node === "verify");
  const routeEvent = trajectoryEvents.find(e => e.node === "route");

  const extractedFields = extractEvent?.output?.extractedFields || currentAgentRun?.extractedFields || {};
  const fieldConfidence = extractEvent?.output?.fieldConfidence || currentAgentRun?.fieldConfidence || {};

  const overallConfidence = verifyEvent?.output?.overallConfidence ?? currentAgentRun?.overallConfidence ?? 0;
  const verificationNotes = verifyEvent?.output?.verificationNotes || currentAgentRun?.verificationNotes || [];

  const decision = routeEvent?.output?.decision || currentAgentRun?.decision || "escalate";
  const routeReasoning = routeEvent?.reasoning || "";

  return (
    <div className="space-y-6">
      {/* Top Controls: Email Case Selector */}
      <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <label htmlFor="email-select" className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">
            Select Test Case ({emails.length} Total)
          </label>
          <select
            id="email-select"
            value={selectedEmailId}
            onChange={(e) => setSelectedEmailId(e.target.value)}
            className="bg-slate-50 border border-slate-300 text-slate-900 text-sm rounded-md font-medium px-3 py-2 focus:ring-2 focus:ring-slate-400 focus:outline-none min-w-[280px]"
          >
            {emails.map((e) => (
              <option key={e.id} value={e.id}>
                {e.id} — {e.tags?.join(", ") || "email"} ({e.groundTruth?.contactName || "No Name"})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500">Case Tags:</span>
          {currentEmail?.tags?.map((tag: string) => (
            <span key={tag} className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono">
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Main 2-Column Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Panel: Raw Input Email (Monospace) */}
        <div className="lg:col-span-5 bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 flex justify-between items-center">
            <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Input: Raw Inbound Email Text
            </h3>
            <span className="text-xs font-mono text-slate-500">{selectedEmailId}</span>
          </div>
          <div className="p-4 bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed whitespace-pre-wrap flex-1 min-h-[320px]">
            {currentEmail?.rawText || "No email text available."}
          </div>
        </div>

        {/* Right Panel: Vertical Stepper (Extract -> Verify -> Route) */}
        <div className="lg:col-span-7 bg-white rounded-lg border border-slate-200 shadow-sm p-6 space-y-6">
          <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider pb-2 border-b border-slate-100">
            LangGraph Execution Pipeline (Extract → Verify → Route)
          </h3>

          {/* STAGE 1: EXTRACT NODE */}
          <div className="relative pl-6 border-l-2 border-slate-300">
            <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-bold">
              1
            </div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-slate-900 text-sm">Stage 1: Extract Node</h4>
              <span className="text-xs text-slate-500 font-mono">Single LLM Pass</span>
            </div>

            <div className="bg-slate-50 rounded-md border border-slate-200 p-3 space-y-2 text-xs">
              {Object.keys(extractedFields).length === 0 ? (
                <p className="text-slate-400 italic">No fields extracted.</p>
              ) : (
                Object.entries(extractedFields).map(([key, val]) => {
                  const conf = fieldConfidence[key];
                  const confColor =
                    conf >= 0.9 ? "bg-emerald-100 text-emerald-800 border-emerald-300" :
                    conf >= 0.7 ? "bg-amber-100 text-amber-800 border-amber-300" :
                    "bg-rose-100 text-rose-800 border-rose-300";
                  return (
                    <div key={key} className="flex items-center justify-between py-1 border-b border-slate-200 last:border-0">
                      <span className="font-mono text-slate-600 font-medium">{key}:</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{val === null ? "null" : String(val)}</span>
                        {conf !== undefined && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono border font-semibold ${confColor}`}>
                            conf: {conf}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              {extractEvent?.reasoning && (
                <p className="text-[11px] text-slate-500 italic mt-2 border-t border-slate-200 pt-2">
                  <span className="font-semibold not-italic">Rationale:</span> {extractEvent.reasoning}
                </p>
              )}
            </div>
          </div>

          {/* STAGE 2: VERIFY NODE */}
          <div className="relative pl-6 border-l-2 border-slate-300">
            <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-bold">
              2
            </div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-slate-900 text-sm">Stage 2: Verify Node</h4>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Overall Confidence:</span>
                <span className={`px-2 py-0.5 rounded font-mono text-xs font-bold border ${
                  overallConfidence >= 0.75
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : "bg-rose-100 text-rose-800 border-rose-300"
                }`}>
                  {overallConfidence.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 rounded-md border border-slate-200 p-3 space-y-2 text-xs">
              <span className="font-semibold text-slate-700 block mb-1">Adversarial Verification Notes:</span>
              {verificationNotes.length === 0 ? (
                <p className="text-slate-400 italic">No verification notes recorded.</p>
              ) : (
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {verificationNotes.map((note: string, idx: number) => (
                    <li key={idx} className={note.toLowerCase().includes("flag") || note.toLowerCase().includes("discrepan") || note.toLowerCase().includes("misattribution") || note.toLowerCase().includes("multi-intent") ? "text-amber-800 font-medium" : ""}>
                      {note}
                    </li>
                  ))}
                </ul>
              )}
              {verifyEvent?.reasoning && (
                <p className="text-[11px] text-slate-500 italic mt-2 border-t border-slate-200 pt-2">
                  <span className="font-semibold not-italic">Audit Rationale:</span> {verifyEvent.reasoning}
                </p>
              )}
            </div>
          </div>

          {/* STAGE 3: ROUTE NODE */}
          <div className="relative pl-6 border-l-2 border-slate-300">
            <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] font-bold">
              3
            </div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-slate-900 text-sm">Stage 3: Route Node</h4>
              <span className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider border ${
                decision === "auto_commit"
                  ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                  : "bg-amber-100 text-amber-800 border-amber-300"
              }`}>
                {decision === "auto_commit" ? "✓ Auto-Committed" : "⚠️ Escalated for Review"}
              </span>
            </div>

            <div className="bg-slate-50 rounded-md border border-slate-200 p-3 text-xs space-y-1">
              <p className="font-medium text-slate-800">
                <span className="text-slate-500">Routing Rationale:</span> {routeReasoning || "Decision determined by verification confidence and risk rules."}
              </p>
              <p className="text-[11px] text-slate-500 border-t border-slate-200 pt-1 mt-1">
                Side-Effect Executed: {decision === "auto_commit" ? "autoCommitHandler() → Saved to crm_contacts table" : "escalationQueueHandler() → Queued in escalation_queue table"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
