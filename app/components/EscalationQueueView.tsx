"use client";

import { useState } from "react";

interface EscalationQueueViewProps {
  escalations: any[];
  agentRaw: any[];
}

export default function EscalationQueueView({ escalations: initialEscalations, agentRaw }: EscalationQueueViewProps) {
  // Combine items from escalation_queue DB table and agent_raw.json decision='escalate'
  const escalatedAgentItems = agentRaw.filter(a => a.decision === "escalate");
  const [items, setItems] = useState<any[]>(() => {
    const combined = [...initialEscalations];
    for (const a of escalatedAgentItems) {
      if (!combined.some(c => c.email_id === a.emailId)) {
        combined.push({
          id: `esc-${a.emailId}`,
          email_id: a.emailId,
          raw_text: a.rawText,
          contact_name: a.extractedFields?.contactName || "",
          contact_email: a.extractedFields?.contactEmail || "",
          role_of_interest: a.extractedFields?.roleOfInterest || "",
          source: a.extractedFields?.source || "",
          next_action: a.extractedFields?.nextAction || "",
          overall_confidence: a.overallConfidence || 0.5,
          verification_notes: JSON.stringify(a.verificationNotes || []),
          status: "pending"
        });
      }
    }
    return combined;
  });

  const [editingFields, setEditingFields] = useState<Record<string, any>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleResolve = async (id: string, action: "approve" | "correct") => {
    setLoadingId(id);
    try {
      const corrected = editingFields[id] || {};
      const res = await fetch("/api/escalation/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, correctedFields: corrected })
      });
      if (res.ok) {
        setItems(prev => prev.map(item => item.id === id ? { ...item, status: action === "approve" ? "approved" : "corrected" } : item));
      }
    } catch (err) {
      console.error("Resolve error:", err);
    } finally {
      setLoadingId(null);
    }
  };

  const pendingCount = items.filter(i => i.status === "pending").length;
  const resolvedCount = items.filter(i => i.status !== "pending").length;

  return (
    <div className="space-y-6">
      {/* Top Header & Summary Stats */}
      <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Human-in-the-Loop Escalation Queue</h2>
          <p className="text-slate-500 text-xs mt-1">
            Enforces Ground Rule 04: Human approval required before consequential CRM write actions on low-confidence or ambiguous leads.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
            Pending Review: <span className="font-bold font-mono">{pendingCount}</span>
          </div>
          <div className="px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            Committed / Resolved: <span className="font-bold font-mono">{resolvedCount}</span>
          </div>
        </div>
      </div>

      {/* Escalation Queue Items List */}
      {items.length === 0 ? (
        <div className="bg-white p-8 rounded-lg border border-slate-200 text-center text-slate-500 text-sm">
          No escalated cases found in queue.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const isResolved = item.status !== "pending";
            let notes: string[] = [];
            try {
              notes = typeof item.verification_notes === "string" ? JSON.parse(item.verification_notes) : (item.verification_notes || []);
            } catch {
              notes = [item.verification_notes];
            }

            const currentName = editingFields[item.id]?.contactName ?? (item.contact_name || "");
            const currentEmail = editingFields[item.id]?.contactEmail ?? (item.contact_email || "");
            const currentRole = editingFields[item.id]?.roleOfInterest ?? (item.role_of_interest || "");
            const currentNextAction = editingFields[item.id]?.nextAction ?? (item.next_action || "");

            return (
              <div
                key={item.id}
                className={`bg-white rounded-lg border shadow-sm p-5 space-y-4 ${
                  isResolved ? "border-emerald-200 bg-emerald-50/20" : "border-amber-200"
                }`}
              >
                {/* Item Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-sm text-slate-900">{item.email_id}</span>
                    <span className="text-xs text-slate-400">|</span>
                    <span className="text-xs text-slate-600 font-mono">Conf: {(item.overall_confidence || 0).toFixed(2)}</span>
                  </div>

                  <span className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase tracking-wider border ${
                    item.status === "approved" ? "bg-emerald-100 text-emerald-800 border-emerald-300" :
                    item.status === "corrected" ? "bg-blue-100 text-blue-800 border-blue-300" :
                    "bg-amber-100 text-amber-800 border-amber-300"
                  }`}>
                    {item.status === "approved" ? "✓ Approved & Committed" :
                     item.status === "corrected" ? "✓ Corrected & Committed" :
                     "⚠️ Pending Human Review"}
                  </span>
                </div>

                {/* Audit Rationale (Why it was escalated) */}
                <div className="bg-amber-50/60 border border-amber-200/80 rounded-md p-3 text-xs space-y-1">
                  <span className="font-semibold text-amber-900 uppercase tracking-wider text-[10px] block">
                    Escalation Rationale (Audit Notes):
                  </span>
                  <ul className="list-disc pl-4 text-amber-900 space-y-0.5">
                    {notes.map((n, idx) => (
                      <li key={idx}>{n}</li>
                    ))}
                  </ul>
                </div>

                {/* Editable Field Form */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500 font-medium block mb-1">Contact Name</label>
                    <input
                      type="text"
                      disabled={isResolved}
                      value={currentName}
                      onChange={(e) => setEditingFields({
                        ...editingFields,
                        [item.id]: { ...editingFields[item.id], contactName: e.target.value }
                      })}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 font-medium text-slate-900 focus:bg-white disabled:opacity-75"
                    />
                  </div>

                  <div>
                    <label className="text-slate-500 font-medium block mb-1">Contact Email</label>
                    <input
                      type="text"
                      disabled={isResolved}
                      value={currentEmail}
                      onChange={(e) => setEditingFields({
                        ...editingFields,
                        [item.id]: { ...editingFields[item.id], contactEmail: e.target.value }
                      })}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 font-medium text-slate-900 focus:bg-white disabled:opacity-75"
                    />
                  </div>

                  <div>
                    <label className="text-slate-500 font-medium block mb-1">Role of Interest</label>
                    <input
                      type="text"
                      disabled={isResolved}
                      value={currentRole}
                      onChange={(e) => setEditingFields({
                        ...editingFields,
                        [item.id]: { ...editingFields[item.id], roleOfInterest: e.target.value }
                      })}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 font-medium text-slate-900 focus:bg-white disabled:opacity-75"
                    />
                  </div>

                  <div>
                    <label className="text-slate-500 font-medium block mb-1">Next Action</label>
                    <input
                      type="text"
                      disabled={isResolved}
                      value={currentNextAction}
                      onChange={(e) => setEditingFields({
                        ...editingFields,
                        [item.id]: { ...editingFields[item.id], nextAction: e.target.value }
                      })}
                      className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1.5 font-medium text-slate-900 focus:bg-white disabled:opacity-75"
                    />
                  </div>
                </div>

                {/* Raw Email Snippet */}
                <div className="bg-slate-900 text-slate-200 p-3 rounded font-mono text-[11px] max-h-24 overflow-y-auto whitespace-pre-wrap">
                  {item.raw_text}
                </div>

                {/* Action Buttons */}
                {!isResolved && (
                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleResolve(item.id, "approve")}
                      disabled={loadingId === item.id}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-sm transition-colors"
                    >
                      {loadingId === item.id ? "Processing..." : "Approve & Commit to CRM"}
                    </button>
                    <button
                      onClick={() => handleResolve(item.id, "correct")}
                      disabled={loadingId === item.id}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs shadow-sm transition-colors"
                    >
                      Correct & Commit
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
