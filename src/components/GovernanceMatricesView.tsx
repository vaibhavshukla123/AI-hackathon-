import React from 'react';
import { ArrowRight, Layers, ShieldAlert, PhoneCall, SearchCheck } from 'lucide-react';

export const GovernanceMatricesView: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Unified Architecture & Decision Flow */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-700 uppercase tracking-wide">
          <Layers className="w-4 h-4" />
          Unified Product Architecture &amp; End-to-End Decision Flow
        </div>
        <h1 className="text-lg font-semibold text-slate-900">
          Why Case Intelligence, Call Me Alert &amp; Guardian AI Belong in One Platform
        </h1>
        <p className="text-xs text-slate-600 leading-relaxed max-w-4xl">
          Enterprise support failures happen across three linked handoffs: (1) slow or siloed triage leads TSRs to promise callbacks they forget under incident load, (2) unscheduled callbacks trigger angry client escalations, and (3) rushing AI-generated replies under SLA pressure exposes clients to hallucinations, context collapse, tone-deaf responses, or internal data leaks. Meridian Desk connects all three under strict RBAC (Customer, TSR, Team Lead).
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <SearchCheck className="w-4 h-4 text-blue-700" />
                1. Case Intelligence
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block" />
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Multi-Source Ingestion &rarr; Diagnostic Signal Extraction &rarr; Parallel 4-Source Retrieval (Past Cases, Active Cases, Bugs, Playbooks) &rarr; Version Drift &amp; Novel Guardrail &rarr; Grounded TSR Synthesis.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-amber-700" />
                2. Call Me Alert
              </span>
              <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block" />
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Gmail Thread Ingestion &rarr; Semantic Intent &amp; Idiom Filtering &rarr; SLA Deadline Inference &rarr; Google Calendar Free/Busy Check &rarr; Google Chat HITL Invite / Out-of-Band Auto-Resolve / Stage 3 Escalation.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-700" />
                3. Guardian AI
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              TSR Prompt (Bias Check) &rarr; AI Draft &rarr; 5-Trap + Data Leak Scanner &rarr; Guided Rewrite &amp; Redaction &rarr; SME / Team Lead Verification Routing &rarr; Safe Client Delivery.
            </p>
          </div>
        </div>
      </div>

      {/* Guardian AI 5-Trap Coverage Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Guardian AI — 5-Trap Coverage Matrix</h2>
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3">AI Support Trap</th>
                <th className="py-2.5 px-3">How It Is Detected</th>
                <th className="py-2.5 px-3">Plain-Language Alert Raised</th>
                <th className="py-2.5 px-3">Guided Shield &amp; SME Orchestration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="py-2.5 px-3 font-semibold text-slate-900">Hallucination</td>
                <td className="py-2.5 px-3 text-slate-700">Cross-checks draft commands/claims against Case Intelligence playbooks &amp; deprecated flag list (e.g. <code className="text-[11px]">--legacy-pool-override</code>, self-serve refund claims).</td>
                <td className="py-2.5 px-3 text-slate-700">"Draft references removed v3 flag or unverified root cause on novel issue."</td>
                <td className="py-2.5 px-3 text-slate-700">Apply grounded PB rewrite; route novel/high-risk claims to Escalation Engineering / Lead.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-semibold text-slate-900">Context Collapse</td>
                <td className="py-2.5 px-3 text-slate-700">Compares draft against pinned ticket constraints (OS/Mobile vs Desktop, normal CPU/RAM, no firewall change, v4.2, 24h refund Yes).</td>
                <td className="py-2.5 px-3 text-slate-700">"Draft contradicts earlier constraint (e.g. Windows steps on Mobile ticket)."</td>
                <td className="py-2.5 px-3 text-slate-700">Re-pin earlier constraints and regenerate aligned steps before send.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-semibold text-slate-900">Empathy Gap</td>
                <td className="py-2.5 px-3 text-slate-700">Detects robotic boilerplate ("I hope this email finds you well!") paired with P1 severity, SLA breach, or frustrated client thread.</td>
                <td className="py-2.5 px-3 text-slate-700">"Robotic boilerplate detected on high-stakes or frustrated customer thread."</td>
                <td className="py-2.5 px-3 text-slate-700">Replace with direct operational impact acknowledgment + concrete Meet/fix timeline.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-semibold text-slate-900">Documentation Gaps</td>
                <td className="py-2.5 px-3 text-slate-700">Flags invented internal teams, scripts, or SOPs ("Tier-4 Quantum Desk", <code className="text-[11px]">fix_drive_sync.sh</code>) absent from verified playbooks.</td>
                <td className="py-2.5 px-3 text-slate-700">"Draft invents unverified internal SOP or fictional escalation desk."</td>
                <td className="py-2.5 px-3 text-slate-700">Strip fictional SOPs and route to SecOps / Billing Ops / Team Lead SME queue.</td>
              </tr>
              <tr>
                <td className="py-2.5 px-3 font-semibold text-slate-900">Confirmation Bias</td>
                <td className="py-2.5 px-3 text-slate-700">Analyzes the TSR's input prompt for leading premises ("Confirm this 403 is their firewall") + draft echoing unproven blame.</td>
                <td className="py-2.5 px-3 text-slate-700">"Leading prompt biased the AI to blame customer config instead of checking BUG-4031."</td>
                <td className="py-2.5 px-3 text-slate-700">Reframe prompt neutrally and verify against server-side Case Intelligence evidence.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Call Me Alert Edge-Case Matrix + Case Intelligence Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Call Me Alert — Edge-Case &amp; Signal Matrix</h2>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Scenario</th>
                  <th className="py-2 px-3">Signal &amp; Logic</th>
                  <th className="py-2 px-3">Lifecycle Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-2 px-3 font-medium">Explicit / Implicit Request</td>
                  <td className="py-2 px-3 text-slate-600">"hop on a quick Meet" vs "call it a day" idiom filter</td>
                  <td className="py-2 px-3 text-slate-700">Stage 1 Google Chat HITL card; idioms ignored cleanly.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Out-of-Band Scheduling</td>
                  <td className="py-2 px-3 text-slate-600">Matches attendee emails, case ID &amp; time window</td>
                  <td className="py-2 px-3 text-slate-700">Stage 2 Auto-Resolve even if scheduled directly in Calendar.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Ambiguous Timeframe</td>
                  <td className="py-2 px-3 text-slate-600">"soon" / "today" mapped to SLA policy (P1=1h, P2=4h)</td>
                  <td className="py-2 px-3 text-slate-700">Transparent deadline reasoning shown on alert card.</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Mutual Deferral / Decline</td>
                  <td className="py-2 px-3 text-slate-600">"Actually, email works better — no need for a Meet"</td>
                  <td className="py-2 px-3 text-slate-700">Alert status flips to Cancelled (Mutual Agreement).</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Angry Repeat Follow-up</td>
                  <td className="py-2 px-3 text-slate-600">"Still waiting for that call invite..." sentiment override</td>
                  <td className="py-2 px-3 text-slate-700">Accelerates straight to Stage 3 Team Lead escalation.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Case Intelligence — Precedent Coverage Matrix</h2>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Edge Case</th>
                  <th className="py-2 px-3">Retrieval Behavior</th>
                  <th className="py-2 px-3">Demo Case ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="py-2 px-3 font-medium">Symptom-to-Root-Cause Gap</td>
                  <td className="py-2 px-3 text-slate-600">"Export hangs at 80%" maps to thread-pool exhaustion</td>
                  <td className="py-2 px-3 font-mono text-slate-800">CASE-9104</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Concurrent Emerging Incident</td>
                  <td className="py-2 px-3 text-slate-600">Surfaces active peer ticket &amp; alerts Team Lead cluster</td>
                  <td className="py-2 px-3 font-mono text-slate-800">CASE-9104 + 9088</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Version &amp; Environment Drift</td>
                  <td className="py-2 px-3 text-slate-600">Flags v3.9 legacy fix incompatible with v4.2</td>
                  <td className="py-2 px-3 font-mono text-slate-800">CASE-8410</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Unverified vs Confirmed Fix</td>
                  <td className="py-2 px-3 text-slate-600">Down-weights "Closed - No Response" speculative thread</td>
                  <td className="py-2 px-3 font-mono text-slate-800">CASE-8519</td>
                </tr>
                <tr>
                  <td className="py-2 px-3 font-medium">Novel / Unindexed Issue</td>
                  <td className="py-2 px-3 text-slate-600">Flags &lt;50% confidence &amp; serves PB-000 data collection</td>
                  <td className="py-2 px-3 font-mono text-slate-800">CASE-9601</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
