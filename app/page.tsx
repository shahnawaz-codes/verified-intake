export default function Home() {
  return (
    <div className="max-w-6xl mx-auto p-8">
      <header className="mb-8 border-b pb-4">
        <h1 className="text-2xl font-bold text-slate-900">Verified Email-to-CRM Intake Agent</h1>
        <p className="text-slate-600 text-sm mt-1">
          Confidence-scored extraction & human-in-the-loop escalation dashboard
        </p>
      </header>

      <main className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800 mb-2">Phase 0 Ready</h2>
          <p className="text-sm text-slate-600">
            Next.js API routes scaffolding complete. SQLite mock CRM store initialized.
          </p>
        </div>

        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800 mb-2">Dataset Loaded</h2>
          <p className="text-sm text-slate-600">
            10 synthetic email cases configured in <code className="bg-slate-100 px-1 py-0.5 rounded text-xs">/data/emails.json</code>.
          </p>
        </div>

        <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-800 mb-2">Next Steps</h2>
          <p className="text-sm text-slate-600">
            Phase 1 Baseline Extractor & Phase 2 LangGraph 3-Node Agent pipeline implementation.
          </p>
        </div>
      </main>
    </div>
  );
}
