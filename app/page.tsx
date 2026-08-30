"use client";

import { useEffect, useState } from "react";
import LiveTrajectoryView from "./components/LiveTrajectoryView";
import EscalationQueueView from "./components/EscalationQueueView";
import ComparisonView from "./components/ComparisonView";

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<"trajectory" | "escalation" | "comparison">("trajectory");
  const [data, setData] = useState<{
    emails: any[];
    results: any;
    baselineRaw: any[];
    agentRaw: any[];
    trajectories: Record<string, any[]>;
    crmContacts: any[];
    escalations: any[];
    activeModelInfo?: {
      provider: string;
      model: string;
      fullString: string;
    };
  } | null>(null);

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/data")
      .then((res) => res.json())
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load dashboard data:", err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8">
        <div className="text-sm font-medium text-slate-600 font-mono">Loading dashboard evaluation data...</div>
      </div>
    );
  }

  const emails = data?.emails || [];
  const results = data?.results;
  const agentRaw = data?.agentRaw || [];
  const trajectories = data?.trajectories || {};
  const escalations = data?.escalations || [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Verified Email-to-CRM Intake Agent
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Confidence-scored extraction & human-in-the-loop escalation dashboard (LangGraph 3-Node Architecture)
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono bg-slate-100 px-3 py-1.5 rounded border border-slate-200">
            <span className="text-slate-500">Provider:</span>
            <span className="font-semibold text-slate-800">
              {data?.activeModelInfo?.fullString || "Google Gemini (gemini-3.5-flash-lite)"}
            </span>
          </div>
        </div>

        {/* Screen Switcher Tabs (Strictly 3 Screens per DESIGN.md) */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex space-x-6 border-t border-slate-100" aria-label="Tabs">
            <button
              onClick={() => setActiveTab("trajectory")}
              className={`py-3 px-1 border-b-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                activeTab === "trajectory"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
              }`}
            >
              1. Live Trajectory View
            </button>

            <button
              onClick={() => setActiveTab("escalation")}
              className={`py-3 px-1 border-b-2 text-xs font-semibold uppercase tracking-wider transition-colors flex items-center gap-2 ${
                activeTab === "escalation"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
              }`}
            >
              <span>2. Escalation Queue View</span>
              {agentRaw.filter((a) => a.decision === "escalate").length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-800 text-[10px] font-mono font-bold">
                  {agentRaw.filter((a) => a.decision === "escalate").length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab("comparison")}
              className={`py-3 px-1 border-b-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                activeTab === "comparison"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
              }`}
            >
              3. Baseline vs. Agent Comparison
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1 w-full">
        {activeTab === "trajectory" && (
          <LiveTrajectoryView emails={emails} trajectories={trajectories} agentRaw={agentRaw} />
        )}

        {activeTab === "escalation" && (
          <EscalationQueueView escalations={escalations} agentRaw={agentRaw} />
        )}

        {activeTab === "comparison" && (
          <ComparisonView emails={emails} results={results} />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-3 text-center text-xs text-slate-400">
        Verified Email-to-CRM Intake Agent — LangGraph (TypeScript) + Next.js + SQLite
      </footer>
    </div>
  );
}
