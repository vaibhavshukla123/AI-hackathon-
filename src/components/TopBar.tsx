import React from 'react';
import { RotateCcw, ExternalLink, Download, Shield } from 'lucide-react';
import type { Persona, SupportCase, VerificationQueueItem, CallbackAlert } from '../types';

export type AgentTopTab = 'console' | 'workspace_sim' | 'matrices';

interface TopBarProps {
  persona: Persona;
  cases: SupportCase[];
  callbackAlerts: CallbackAlert[];
  verificationQueue: VerificationQueueItem[];
  activeTab: AgentTopTab;
  liveConnected: boolean;
  onSelectTab: (tab: AgentTopTab) => void;
  onSelectPersona: (personaId: string) => void;
  onResetDemo: () => void;
  resetting: boolean;
}

export const TopBar: React.FC<TopBarProps> = ({
  persona,
  cases,
  callbackAlerts,
  verificationQueue,
  activeTab,
  liveConnected,
  onSelectTab,
  onSelectPersona,
  onResetDemo,
  resetting
}) => {
  const isCustomer = persona.role === 'customer';
  const isLead = persona.role === 'team_lead';

  const totalCount = cases.length;
  const openCount = cases.filter((c) => c.status.startsWith('Open')).length;
  const investigatingCount = cases.filter((c) => /investigating|active/i.test(c.status)).length;
  const escalatedCount =
    cases.filter((c) => /escalat|sla at risk/i.test(c.status)).length +
    callbackAlerts.filter((a) => a.status === 'Escalated to Manager').length;
  const resolvedCount = cases.filter((c) => /resolved|verified reply|closed/i.test(c.status)).length;
  const pendingSmeCount = verificationQueue.filter((v) => v.status === 'Pending SME Review').length;

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-200/90 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
      <div className="max-w-[1640px] mx-auto px-5 h-14 flex items-center justify-between gap-4">
        {/* Brand */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#1A73E8] text-white flex items-center justify-center shrink-0 shadow-xs">
            <Shield className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[14px] text-gray-900 tracking-tight">Meridian Support</span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-200">
                {isCustomer ? `${persona.org}` : isLead ? 'Team Lead' : 'TSR Agent'}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-gray-500">
                <span className={`w-1.5 h-1.5 rounded-full ${liveConnected ? 'bg-emerald-600' : 'bg-gray-300'}`} />
                {liveConnected ? 'Live' : 'Syncing'}
              </span>
            </div>
            <div className="text-[11px] text-gray-500 hidden md:block truncate">
              {isCustomer
                ? 'Customer Help Center & Live Support'
                : 'Case Intelligence · Callback SLA · Response Governance'}
            </div>
          </div>
        </div>

        {/* Navigation Tabs (Staff Only) */}
        {!isCustomer && (
          <nav className="hidden md:flex items-center gap-7 h-full text-[13px] font-medium">
            {(
              [
                ['console', 'Case Workspace'],
                ['workspace_sim', 'Calendar & Ledger'],
                ['matrices', 'Governance & Matrices']
              ] as const
            ).map(([id, label]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => onSelectTab(id)}
                  className={`h-full border-b-2 px-1 transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1A73E8] text-[#1A73E8] font-semibold'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Controls */}
        <div className="flex items-center gap-2.5 text-xs">
          {isCustomer ? (
            <a
              href="/?persona=tsr-arjun"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-medium transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-gray-500" />
              Agent Workspace
            </a>
          ) : (
            <>
              <a
                href="/customer"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-medium transition"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#1A73E8]" />
                <span className="hidden sm:inline">Customer Portal</span>
              </a>

              <div className="flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200">
                <button
                  onClick={() => onSelectPersona('tsr-arjun')}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition ${
                    persona.role === 'tsr' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  TSR
                </button>
                <button
                  onClick={() => onSelectPersona('lead-priya')}
                  className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition ${
                    persona.role === 'team_lead' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  Team Lead
                </button>
              </div>
            </>
          )}

          <button
            onClick={onResetDemo}
            disabled={resetting}
            title="Reset Demo Data"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 font-medium cursor-pointer disabled:opacity-50 transition"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

      {/* Team Lead Operations KPI Strip */}
      {isLead && (
        <div className="bg-[#F9FAFB] border-t border-gray-200 px-5 py-2">
          <div className="max-w-[1640px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-5 text-gray-600">
              <span className="font-semibold text-gray-700">Operations Summary</span>
              <span>
                Total <strong className="text-gray-900 tabular-nums">{totalCount}</strong>
              </span>
              <span>
                Open <strong className="text-gray-900 tabular-nums">{openCount}</strong>
              </span>
              <span>
                Investigating <strong className="text-[#1A73E8] tabular-nums">{investigatingCount}</strong>
              </span>
              <span>
                SLA Escalated <strong className="text-red-700 tabular-nums">{escalatedCount}</strong>
              </span>
              <span>
                Resolved <strong className="text-emerald-700 tabular-nums">{resolvedCount}</strong>
              </span>
              {pendingSmeCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-semibold text-[11px]">
                  Pending SME Sign-Off: {pendingSmeCount}
                </span>
              )}
            </div>
            <a
              href="/api/lead/report/csv?persona=lead-priya"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium"
            >
              <Download className="w-3 h-3 text-gray-500" />
              Export Ops CSV
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
