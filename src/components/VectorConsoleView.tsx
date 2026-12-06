import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  MessageSquare,
  Mail,
  Send,
  Bug,
  BookOpen,
  Activity,
  History,
  Video,
  AlertCircle,
  CheckCircle2,
  Lock,
  ThumbsUp,
  Link2,
  Flag,
  Plus,
  Clock,
  SlidersHorizontal,
  ShieldCheck,
  Copy,
  FileText
} from 'lucide-react';
import type {
  CallbackAlert,
  CaseIntelligenceResult,
  GuardianEvaluation,
  PrecedentMatch,
  SupportCase,
  WorkspacePayload
} from '../types';

interface VectorConsoleViewProps {
  workspace: WorkspacePayload;
  selectedCaseId: string;
  intelligence: CaseIntelligenceResult | null;
  loadingIntel: boolean;
  typingActor: string | null;
  onSelectCase: (caseId: string) => void;
  onRefreshIntelligence: (overrideSignals?: Record<string, string>) => Promise<void>;
  onUpdateStatus: (caseId: string, status: string, reason?: string) => Promise<void>;
  onReassignCase: (caseId: string, newTsrId: string, notes?: string) => Promise<void>;
  onAddInternalNote: (caseId: string, body: string) => Promise<void>;
  onFeedback: (action: string, targetId?: string) => Promise<void>;
  onSendTyping: (caseId: string, isTyping: boolean) => void;
  onGetAlertSlots: (alertId: string) => Promise<{ startTime: string; endTime: string; available: boolean; label: string }[]>;
  onUpdateDraftAlert: (
    alertId: string,
    payload: { startTime?: string; endTime?: string; slotLabel?: string; title?: string }
  ) => Promise<void>;
  onApproveMeet: (
    alertId: string,
    slot?: { startTime?: string; endTime?: string; slotLabel?: string; title?: string }
  ) => Promise<void>;
  onSnoozeAlert: (alertId: string) => Promise<void>;
  onDismissAlert: (alertId: string) => Promise<void>;
  onEscalateAlert: (alertId: string) => Promise<void>;
  onReassignAlert: (alertId: string, newTsrId: string) => Promise<void>;
  onGenerateAiDraft: (caseId: string, promptText: string) => Promise<{ draftText: string; evaluation: GuardianEvaluation }>;
  onEvaluateGuardian: (caseId: string, promptText: string, draftText: string) => Promise<GuardianEvaluation>;
  onRedactText: (draftText: string) => Promise<string>;
  onRequestVerification: (caseId: string, promptText: string, draftText: string) => Promise<void>;
  onDecideVerification: (
    itemId: string,
    decision: 'Approved' | 'Changes Requested',
    reviewerNotes: string,
    approvedText?: string
  ) => Promise<void>;
  onDeliverVerified: (caseId: string, promptText: string, draftText: string, autoBotReply: boolean) => Promise<void>;
  onOpenNewCase: () => void;
}

type QueueFilter = 'all' | 'chat' | 'email' | 'alerts' | 'escalated';
type KnowledgeFilter = 'all' | 'buganizer' | 'playbook' | 'active_vector' | 'resolved_vector';
const ALL_FIVE_TRAPS = ['Hallucination', 'Context Collapse', 'Empathy Gap', 'Documentation Gaps', 'Confirmation Bias'];

export const VectorConsoleView: React.FC<VectorConsoleViewProps> = ({
  workspace,
  selectedCaseId,
  intelligence,
  loadingIntel,
  typingActor,
  onSelectCase,
  onRefreshIntelligence,
  onUpdateStatus,
  onReassignCase,
  onAddInternalNote,
  onFeedback,
  onSendTyping,
  onGetAlertSlots,
  onUpdateDraftAlert,
  onApproveMeet,
  onSnoozeAlert,
  onDismissAlert,
  onEscalateAlert,
  onReassignAlert,
  onGenerateAiDraft,
  onEvaluateGuardian,
  onRedactText,
  onRequestVerification,
  onDecideVerification,
  onDeliverVerified,
  onOpenNewCase
}) => {
  const activeCase: SupportCase | undefined =
    workspace.cases.find((c) => c.id === selectedCaseId) || workspace.cases[0];

  const [search, setSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [knowledgeFilter, setKnowledgeFilter] = useState<KnowledgeFilter>('all');

  // Composer: Direct Live Reply | AI Draft Assistant | Internal Note
  const [composerMode, setComposerMode] = useState<'direct' | 'ai_assist' | 'internal'>('direct');
  const [promptText, setPromptText] = useState('');
  const [draftText, setDraftText] = useState('');
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [evaluation, setEvaluation] = useState<GuardianEvaluation | null>(null);
  const [showTrapInspector, setShowTrapInspector] = useState(false);
  const [composerNote, setComposerNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const [showEscalateInput, setShowEscalateInput] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');
  const [reassignTsrId, setReassignTsrId] = useState('tsr-elena');

  const [editingSlotAlertId, setEditingSlotAlertId] = useState<string | null>(null);
  const [candidateSlots, setCandidateSlots] = useState<{ startTime: string; endTime: string; available: boolean; label: string }[]>([]);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const [sigComp, setSigComp] = useState('');
  const [sigVer, setSigVer] = useState('');
  const [copiedNote, setCopiedNote] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspace.cases.filter((c) => {
      if (queueFilter === 'chat' && (c.channelType || 'email') !== 'chat') return false;
      if (queueFilter === 'email' && (c.channelType || 'email') !== 'email') return false;
      if (queueFilter === 'alerts') {
        const hasOpen = workspace.callbackAlerts.some(
          (a) => a.caseId === c.id && !['Resolved', 'Cancelled (Mutual Agreement)', 'Dismissed'].includes(a.status)
        );
        if (!hasOpen) return false;
      }
      if (queueFilter === 'escalated' && !/escalat|sla at risk/i.test(c.status)) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.customerOrg.toLowerCase().includes(q) ||
        c.component.toLowerCase().includes(q)
      );
    });
  }, [workspace.cases, workspace.callbackAlerts, queueFilter, search]);

  const caseAlert: CallbackAlert | undefined = workspace.callbackAlerts.find((a) => a.caseId === activeCase?.id);
  const pendingSmeForCase = workspace.verificationQueue.find(
    (v) => v.caseId === activeCase?.id && v.status === 'Pending SME Review'
  );

  useEffect(() => {
    if (!activeCase) return;
    setPromptText(`Draft verified ${activeCase.component} troubleshooting steps for ${activeCase.customerName} on ${activeCase.version}.`);
    setDraftText('');
    setEvaluation(null);
    setComposerNote(null);
    setShowEscalateInput(false);
    setEscalateReason('');
    setEditingSlotAlertId(null);
    setShowTrapInspector(false);
    setSigComp(activeCase.component);
    setSigVer(activeCase.version);
    setReassignTsrId(activeCase.assignedTsrId || 'tsr-arjun');
  }, [activeCase?.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeCase?.id, activeCase?.thread?.length, typingActor]);

  useEffect(() => {
    if (!activeCase || composerMode === 'internal') {
      setEvaluation(null);
      return;
    }
    if (!draftText.trim()) {
      setEvaluation(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const effectivePrompt = composerMode === 'ai_assist' ? promptText : '';
        const res = await onEvaluateGuardian(activeCase.id, effectivePrompt, draftText);
        if (!cancelled) setEvaluation(res);
      } catch {
        // ignore transient
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [activeCase?.id, promptText, draftText, composerMode]);

  const handleDraftTyping = (val: string) => {
    setDraftText(val);
    if (!activeCase || composerMode === 'internal') return;
    onSendTyping(activeCase.id, val.trim().length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      onSendTyping(activeCase.id, false);
    }, 2000);
  };

  const handleGenerateAiDraft = async () => {
    if (!activeCase || !promptText.trim()) return;
    setGeneratingDraft(true);
    setComposerNote(null);
    try {
      const res = await onGenerateAiDraft(activeCase.id, promptText);
      setDraftText(res.draftText);
      setEvaluation(res.evaluation);
    } finally {
      setGeneratingDraft(false);
    }
  };

  const handleInsertQuickResolution = () => {
    if (!activeCase) return;
    setComposerMode('direct');
    setComposerNote(null);
    const cleanReply =
      intelligence?.synthesis?.safeClientReply ||
      `Hi ${activeCase.customerName},\n\n${intelligence?.synthesis?.quickResolution || 'We are reviewing your case.'}`;
    setDraftText(cleanReply);
  };

  const handleSendReply = async () => {
    if (!activeCase || !draftText.trim()) return;
    setSending(true);
    setComposerNote(null);
    onSendTyping(activeCase.id, false);
    try {
      if (composerMode === 'internal') {
        await onAddInternalNote(activeCase.id, draftText.trim());
        setDraftText('');
        setComposerNote('Internal note saved (hidden from customer).');
      } else {
        const effectivePrompt = composerMode === 'ai_assist' ? promptText : '';
        await onDeliverVerified(activeCase.id, effectivePrompt, draftText, false);
        setDraftText('');
        setEvaluation(null);
        setComposerNote(`Delivered to ${activeCase.customerName}.`);
      }
    } catch (err) {
      setComposerNote(err instanceof Error ? err.message : 'Blocked by Guardian AI.');
    } finally {
      setSending(false);
    }
  };

  const handleRedact = async () => {
    const cleaned = await onRedactText(draftText);
    setDraftText(cleaned);
    setComposerNote('Internal links, Buganizer IDs, and confidential paths redacted.');
  };

  const handleSafeRewrite = async () => {
    if (!activeCase) return;
    setPromptText(`Provide neutral, grounded ${activeCase.component} remediation steps for ${activeCase.version}.`);
    if (evaluation?.safeRewrite) {
      setDraftText(evaluation.safeRewrite);
    } else if (intelligence?.synthesis?.safeClientReply) {
      setDraftText(intelligence.synthesis.safeClientReply);
    }
    setComposerNote('Applied grounded, constraint-aligned rewrite.');
  };

  const handleOpenEditSlot = async (alertId: string) => {
    if (editingSlotAlertId === alertId) {
      setEditingSlotAlertId(null);
      return;
    }
    const slots = await onGetAlertSlots(alertId);
    setCandidateSlots(slots);
    const firstFree = slots.findIndex((s) => s.available);
    setSelectedSlotIdx(firstFree >= 0 ? firstFree : 0);
    setEditingSlotAlertId(alertId);
  };

  const bugs = intelligence?.results?.bugs || [];
  const playbooks = intelligence?.results?.playbooks || [];
  const activeVectors = intelligence?.results?.activeCases || [];
  const resolvedVectors = intelligence?.results?.pastCases || [];

  const assignedOwnerName =
    workspace.supportTeam.find((t) => t.id === activeCase?.assignedTsrId)?.name || 'Arjun Mehta';

  const hasBlockingRisk =
    composerMode !== 'internal' &&
    !!evaluation &&
    (evaluation.trapsDetected.length > 0 || evaluation.dataLeaksDetected.length > 0);
  const trippedTrapNames = new Set(evaluation?.trapsDetected.map((t) => t.trap) || []);

  return (
    <div className="max-w-[1640px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 lg:h-full">
      {/* ============================================================
          LEFT PANE (3 cols): CLEAN TICKET QUEUE
         ============================================================ */}
      <aside className="lg:col-span-3 bg-white border-r border-gray-200 flex flex-col lg:h-full lg:min-h-0">
        <div className="p-4 border-b border-gray-200 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Tickets ({filteredQueue.length})
            </h2>
            <button
              onClick={onOpenNewCase}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1A73E8] hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Ticket
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, org, symptom..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#1A73E8]"
            />
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ['all', 'All'],
                ['chat', 'Live Chat'],
                ['email', 'Email'],
                ['alerts', 'SLA Alert'],
                ['escalated', 'Escalated']
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setQueueFilter(id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition ${
                  queueFilter === id
                    ? 'bg-gray-900 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
          {filteredQueue.length === 0 ? (
            <div className="p-6 text-xs text-gray-500 text-center">No tickets match this filter.</div>
          ) : (
            filteredQueue.map((c) => {
              const isSelected = c.id === activeCase?.id;
              const isChat = (c.channelType || 'email') === 'chat';
              const alert = workspace.callbackAlerts.find(
                (a) => a.caseId === c.id && !['Resolved', 'Cancelled (Mutual Agreement)', 'Dismissed'].includes(a.status)
              );
              return (
                <button
                  key={c.id}
                  onClick={() => onSelectCase(c.id)}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#EEF4FF] border-l-[3px] border-l-[#1A73E8]' : 'hover:bg-gray-50/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-gray-900">{c.id}</span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-gray-500">
                        {isChat ? <MessageSquare className="w-3 h-3 text-emerald-600" /> : <Mail className="w-3 h-3 text-gray-400" />}
                        {isChat ? 'Chat' : 'Email'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {alert && (
                        <span
                          title={`Callback Alert: ${alert.status}`}
                          className={`w-2 h-2 rounded-full ${
                            alert.status === 'Escalated to Manager' ? 'bg-red-600' : 'bg-amber-500'
                          }`}
                        />
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          c.severity === 'P1'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {c.severity}
                      </span>
                    </div>
                  </div>
                  <div className="text-[12.5px] font-medium text-gray-900 mt-1 line-clamp-2 leading-snug">{c.title}</div>
                  <div className="text-[11px] text-gray-500 mt-1.5 flex items-center justify-between gap-2">
                    <span className="truncate">{c.customerOrg}</span>
                    <span
                      className={`font-medium shrink-0 ${
                        c.status.startsWith('Closed') || c.status === 'Resolved'
                          ? 'text-emerald-700'
                          : /at risk|escalat/i.test(c.status)
                            ? 'text-red-700'
                            : 'text-gray-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* ============================================================
          CENTER PANE (5 cols): CONVERSATION + GOOGLE MEET DRAFT +
          LIVE GUARDIAN REPLY COMPOSER
         ============================================================ */}
      <section className="lg:col-span-5 border-r border-gray-200 bg-[#F7F8FA] flex flex-col lg:h-full lg:min-h-0">
        {!activeCase ? (
          <div className="p-8 text-center text-xs text-gray-500">Select a ticket to view conversation and triage.</div>
        ) : (
          <>
            {/* Ticket Header + Pinned Context Constraints */}
            <div className="bg-white border-b border-gray-200 px-4 py-3.5 space-y-2.5 shrink-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#1A73E8]">{activeCase.id}</span>
                    <span className="text-gray-300">·</span>
                    <span className="font-mono text-gray-600">{activeCase.version}</span>
                    <span className="text-gray-300">·</span>
                    <span className="text-gray-600 truncate">{activeCase.customerOrg}</span>
                  </div>
                  <h1 className="text-[15px] font-semibold text-gray-900 mt-0.5 leading-snug">{activeCase.title}</h1>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    Requester: <strong className="text-gray-700">{activeCase.customerName}</strong> · Assignee:{' '}
                    <strong className="text-gray-800">{assignedOwnerName}</strong>
                    {activeCase.csatRating && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                        CSAT: {activeCase.csatRating}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Pinned Context Constraints (prevents Context Collapse) */}
              {activeCase.constraints && activeCase.constraints.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                  <span className="font-semibold uppercase tracking-wider text-gray-400 mr-0.5">Context:</span>
                  {activeCase.constraints.map((con, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-medium">
                      {con}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Case Status"
                    value={activeCase.status}
                    onChange={(e) => onUpdateStatus(activeCase.id, e.target.value)}
                    className="px-2.5 py-1 text-[11px] font-medium bg-gray-50 border border-gray-300 rounded-md text-gray-800 cursor-pointer"
                  >
                    <option value="Open - In Triage">Open - In Triage</option>
                    <option value="Open - Live Chat">Open - Live Chat</option>
                    <option value="Investigating">Investigating</option>
                    <option value="Waiting on Customer">Waiting on Customer</option>
                    <option value="Callback Scheduled">Callback Scheduled</option>
                    <option value="Verified Reply Sent">Verified Reply Sent</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed - Confirmed Fix">Closed - Confirmed Fix</option>
                    <option value="Open - Reopened">Open - Reopened</option>
                    <option value="Escalated to Team Lead">Escalated to Team Lead</option>
                  </select>
                  <button
                    onClick={() => onUpdateStatus(activeCase.id, 'Resolved')}
                    className="px-2.5 py-1 rounded-md border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-medium cursor-pointer"
                  >
                    Resolve Ticket
                  </button>
                  <button
                    onClick={() => setShowEscalateInput((v) => !v)}
                    className="px-2.5 py-1 rounded-md border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer"
                  >
                    Escalate
                  </button>
                </div>

                {workspace.persona.role === 'team_lead' && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label="Reassign Owner"
                      value={reassignTsrId}
                      onChange={(e) => setReassignTsrId(e.target.value)}
                      className="px-2 py-1 text-[11px] bg-white border border-gray-300 rounded-md"
                    >
                      {workspace.supportTeam.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => onReassignCase(activeCase.id, reassignTsrId, 'Team Lead reassigned')}
                      className="px-2.5 py-1 rounded-md bg-gray-900 hover:bg-gray-800 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Reassign
                    </button>
                  </div>
                )}
              </div>

              {showEscalateInput && (
                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    placeholder="Reason for Team Lead escalation..."
                    className="flex-1 px-2.5 py-1 text-xs bg-white border border-gray-300 rounded-md"
                  />
                  <button
                    onClick={async () => {
                      await onUpdateStatus(activeCase.id, 'Escalated to Team Lead', escalateReason || 'TSR requested escalation');
                      setShowEscalateInput(false);
                    }}
                    className="px-3 py-1 rounded-md bg-red-700 text-white text-xs font-medium cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </div>

            {/* Google Calendar-Styled Meeting Request Draft / SLA Card */}
            {caseAlert && (
              <div className="px-4 py-2.5 border-b border-gray-200 bg-[#F8FAFF] shrink-0">
                <div
                  className={`rounded-lg border p-3 space-y-2 shadow-2xs ${
                    caseAlert.status === 'Escalated to Manager'
                      ? 'bg-red-50/80 border-red-200'
                      : caseAlert.status === 'Resolved'
                        ? 'bg-emerald-50/80 border-emerald-200'
                        : caseAlert.status === 'Dismissed' || caseAlert.status === 'Cancelled (Mutual Agreement)'
                          ? 'bg-gray-50 border-gray-200'
                          : 'bg-white border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex flex-col items-center justify-center shrink-0">
                        <span className="text-[8px] font-bold uppercase text-[#1A73E8]">DEC</span>
                        <span className="text-xs font-bold text-gray-900 leading-none">6</span>
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap text-xs font-semibold text-gray-900">
                          <span>{caseAlert.draftInvite?.title || `Meeting Draft: ${caseAlert.caseId}`}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              caseAlert.status === 'Escalated to Manager'
                                ? 'bg-red-100 text-red-800'
                                : caseAlert.status === 'Resolved'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {caseAlert.status}
                          </span>
                          {caseAlert.customerPositiveConfirmed && caseAlert.status !== 'Resolved' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                              Customer Positive
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-600 mt-0.5 flex flex-wrap items-center gap-x-2">
                          {caseAlert.status === 'Resolved' ? (
                            <span>
                              Approved by <strong>{caseAlert.approvedBy || 'Support'}</strong> ·{' '}
                              <span className="font-mono text-[#1A73E8]">{caseAlert.meetLink}</span>
                            </span>
                          ) : (
                            <>
                              <span>{caseAlert.draftInvite?.slotLabel || caseAlert.proposedSlot?.label}</span>
                              {caseAlert.slaMinutesRemaining > 0 && caseAlert.status === 'Awaiting Agent Approval' && (
                                <span className="inline-flex items-center gap-1 text-gray-500 font-mono">
                                  <Clock className="w-3 h-3" /> {caseAlert.slaMinutesRemaining}m SLA
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-gray-500 flex flex-wrap items-center justify-between gap-2">
                    <span className="italic truncate max-w-full">
                      "{caseAlert.quotedText.slice(0, 88)}"
                      {caseAlert.ignoredIdioms?.length > 0 && ` · ${caseAlert.ignoredIdioms[0]}`}
                    </span>

                    {caseAlert.status === 'Awaiting Agent Approval' && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => onApproveMeet(caseAlert.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <Video className="w-3 h-3" />
                          Confirm &amp; Send Meet
                        </button>
                        <button
                          onClick={() => handleOpenEditSlot(caseAlert.id)}
                          className="px-2 py-1 rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer"
                        >
                          Edit Slot
                        </button>
                        <button
                          onClick={() => onSnoozeAlert(caseAlert.id)}
                          className="px-2 py-1 rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer"
                        >
                          Snooze +1h
                        </button>
                        <button
                          onClick={() => onDismissAlert(caseAlert.id)}
                          className="px-2 py-1 rounded-md bg-white border border-gray-200 hover:bg-gray-50 text-gray-500 text-[11px] font-medium cursor-pointer"
                        >
                          Dismiss
                        </button>
                        <button
                          onClick={() => onEscalateAlert(caseAlert.id)}
                          className="px-2 py-1 rounded-md bg-white border border-red-200 text-red-700 text-[11px] font-medium cursor-pointer"
                        >
                          Simulate Breach
                        </button>
                      </div>
                    )}

                    {caseAlert.status === 'Escalated to Manager' && workspace.persona.role === 'team_lead' && (
                      <button
                        onClick={() => onReassignAlert(caseAlert.id, reassignTsrId)}
                        className="px-2.5 py-1 rounded-md bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Reassign Callback
                      </button>
                    )}
                  </div>

                  {editingSlotAlertId === caseAlert.id && candidateSlots.length > 0 && (
                    <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Agent Meeting Slot"
                        value={selectedSlotIdx}
                        onChange={(e) => setSelectedSlotIdx(Number(e.target.value))}
                        className="flex-1 px-2 py-1 text-[11px] bg-white border border-gray-300 rounded-md"
                      >
                        {candidateSlots.map((sl, i) => (
                          <option key={i} value={i}>
                            {sl.label}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={async () => {
                          const chosen = candidateSlots[selectedSlotIdx];
                          await onUpdateDraftAlert(caseAlert.id, {
                            startTime: chosen.startTime,
                            endTime: chosen.endTime,
                            slotLabel: chosen.label
                          });
                          setEditingSlotAlertId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-gray-900 text-white text-[11px] font-medium cursor-pointer"
                      >
                        Save Draft
                      </button>
                      <button
                        onClick={async () => {
                          const chosen = candidateSlots[selectedSlotIdx];
                          await onApproveMeet(caseAlert.id, {
                            startTime: chosen.startTime,
                            endTime: chosen.endTime,
                            slotLabel: chosen.label
                          });
                          setEditingSlotAlertId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#1A73E8] text-white text-[11px] font-medium cursor-pointer"
                      >
                        Send Selected Slot
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Team Lead Inline SME Sign-Off */}
            {pendingSmeForCase && workspace.persona.role === 'team_lead' && (
              <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs flex items-center justify-between gap-2 shrink-0">
                <div>
                  <strong className="text-amber-950">SME Review Required ({pendingSmeForCase.id}):</strong>{' '}
                  <span className="text-gray-700">{pendingSmeForCase.trapsTriggered.join(', ')}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() =>
                      onDecideVerification(
                        pendingSmeForCase.id,
                        'Approved',
                        'Approved via Team Lead Console.',
                        intelligence?.synthesis?.safeClientReply ||
                          'Hi team, our Security Engineering review recommends switching your Model Armor template to enterprise-structured-v2 rather than disabling policy protection.'
                      )
                    }
                    className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-medium cursor-pointer"
                  >
                    Approve Safe Reply
                  </button>
                  <button
                    onClick={() =>
                      onDecideVerification(pendingSmeForCase.id, 'Changes Requested', 'Please revise per playbook.')
                    }
                    className="px-2 py-1 rounded-md bg-white border border-gray-300 text-gray-700 text-[11px] font-medium cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )}

            {/* Live Chat / Email / Internal Note Thread */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
              <div className="flex items-center justify-center">
                <span className="px-2.5 py-0.5 rounded-full bg-gray-200/70 text-gray-600 text-[10px] font-medium">
                  {(activeCase.channelType || 'email') === 'chat' ? 'Live Chat Session' : 'Email Support Thread'} ·{' '}
                  {new Date(activeCase.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              {activeCase.thread.map((msg) => {
                if (msg.isInternalNote || msg.visibleToCustomer === false) {
                  return (
                    <div key={msg.id} className="mx-4 p-3 rounded-lg bg-amber-50/90 border border-amber-200 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-amber-900 font-semibold">
                        <span className="flex items-center gap-1">
                          <FileText className="w-3 h-3" /> {msg.senderName} · Hidden from Customer
                        </span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-amber-950 whitespace-pre-line leading-relaxed">{msg.body}</p>
                    </div>
                  );
                }

                const isCustomer = msg.senderRole === 'customer';
                const initials = msg.senderName
                  .split(' ')
                  .map((w) => w[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase();

                return (
                  <div key={msg.id} className={`flex items-end gap-2 ${isCustomer ? 'justify-start' : 'justify-end'}`}>
                    {isCustomer && (
                      <div className="w-7 h-7 rounded-full bg-gray-700 text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-xl border text-[12.5px] shadow-2xs ${
                        isCustomer
                          ? 'bg-white border-gray-200 text-gray-800 rounded-bl-xs'
                          : 'bg-[#E8F0FE] border-[#D2E3FC] text-gray-900 rounded-br-xs'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 mb-1">
                        <span className="font-semibold text-[11px] text-gray-900">{msg.senderName}</span>
                        <div className="flex items-center gap-1.5">
                          {msg.guardianVerified && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Verified
                            </span>
                          )}
                          <span className="text-[10px] text-gray-400">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{msg.body}</p>
                    </div>
                    {!isCustomer && (
                      <div className="w-7 h-7 rounded-full bg-[#1A73E8] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                        {initials}
                      </div>
                    )}
                  </div>
                );
              })}

              {typingActor && (
                <div className="text-[11px] text-gray-500 italic px-9">{typingActor} is typing...</div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* 3-Mode Clean Composer + Live Guardian Trust Bar */}
            <div className="bg-white border-t border-gray-200 p-3.5 space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg text-[11px] font-medium">
                  <button
                    onClick={() => setComposerMode('direct')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      composerMode === 'direct' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
                    }`}
                  >
                    Live Reply
                  </button>
                  <button
                    onClick={() => setComposerMode('ai_assist')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      composerMode === 'ai_assist' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
                    }`}
                  >
                    AI Draft Assistant
                  </button>
                  <button
                    onClick={() => setComposerMode('internal')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      composerMode === 'internal' ? 'bg-amber-100 text-amber-950 shadow-2xs' : 'text-gray-600'
                    }`}
                  >
                    Internal Note
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  {composerMode !== 'internal' && (
                    <button
                      onClick={() => setShowTrapInspector((v) => !v)}
                      className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                        hasBlockingRisk ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {hasBlockingRisk
                        ? `${evaluation?.trapsDetected.length || 0} Traps / ${evaluation?.dataLeaksDetected.length || 0} Leaks`
                        : '5/5 Traps Clear'}
                    </button>
                  )}
                  <button
                    onClick={handleInsertQuickResolution}
                    className="text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                  >
                    Insert Grounded Fix
                  </button>
                </div>
              </div>

              {/* Live Trap Inspector Drawer */}
              {showTrapInspector && composerMode !== 'internal' && (
                <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200 flex flex-wrap gap-1.5 text-[10px]">
                  {ALL_FIVE_TRAPS.map((t) => {
                    const tripped = trippedTrapNames.has(t);
                    return (
                      <span
                        key={t}
                        className={`px-2 py-0.5 rounded font-medium border ${
                          tripped
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {t}
                      </span>
                    );
                  })}
                </div>
              )}

              {composerMode === 'ai_assist' && (
                <div className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      placeholder="Prompt AI assistant (checked for Confirmation Bias)..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-gray-50 border border-gray-300 rounded-lg focus:outline-none focus:bg-white focus:border-[#1A73E8]"
                    />
                    <button
                      onClick={handleGenerateAiDraft}
                      disabled={generatingDraft || !promptText.trim()}
                      className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-[11px] font-medium shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {generatingDraft ? 'Drafting...' : 'Generate Draft'}
                    </button>
                  </div>
                </div>
              )}

              {hasBlockingRisk && evaluation && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-red-900 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-red-700" />
                      Guardian Safeguard: Delivery Blocked ({evaluation.riskLevel} Risk)
                    </span>
                    <div className="flex items-center gap-1.5">
                      {evaluation.dataLeaksDetected.length > 0 && (
                        <button
                          onClick={handleRedact}
                          className="px-2 py-0.5 rounded bg-amber-700 text-white text-[10px] font-medium cursor-pointer"
                        >
                          Redact Internal Data
                        </button>
                      )}
                      <button
                        onClick={handleSafeRewrite}
                        className="px-2 py-0.5 rounded bg-gray-900 text-white text-[10px] font-medium cursor-pointer"
                      >
                        Apply Safe Rewrite
                      </button>
                      <button
                        onClick={async () => {
                          await onRequestVerification(activeCase.id, promptText, draftText);
                          setComposerNote(`Routed to ${evaluation.routingOwner} for SME review.`);
                        }}
                        className="px-2 py-0.5 rounded bg-white border border-red-300 text-red-800 text-[10px] font-medium cursor-pointer"
                      >
                        Route to SME
                      </button>
                    </div>
                  </div>

                  {evaluation.dataLeaksDetected.map((lk, i) => (
                    <div key={i} className="text-red-900">
                      <strong>{lk.category}:</strong> <span className="font-mono">{lk.tokens.join(', ')}</span> — {lk.guidance}
                    </div>
                  ))}
                  {evaluation.trapsDetected.map((tr, i) => (
                    <div key={i} className="text-red-900 space-y-0.5">
                      <div>
                        <strong>{tr.trap}:</strong> {tr.whatIsRisk}
                      </div>
                      <div className="text-red-700">
                        Why it matters: {tr.whyItMatters} Action: {tr.guidedAction}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {composerNote && (
                <div className="px-2.5 py-1.5 rounded-md bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                  {composerNote}
                </div>
              )}

              <div className="flex gap-2 items-end">
                <textarea
                  rows={2}
                  value={draftText}
                  onChange={(e) => handleDraftTyping(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (!hasBlockingRisk && draftText.trim()) handleSendReply();
                    }
                  }}
                  placeholder={
                    composerMode === 'internal'
                      ? 'Add a private internal note (visible to TSR & Team Lead only)...'
                      : `Reply to ${activeCase.customerName} (Enter to send)...`
                  }
                  className={`flex-1 p-2.5 text-xs rounded-lg border focus:outline-none leading-relaxed ${
                    composerMode === 'internal'
                      ? 'bg-amber-50/50 border-amber-300 focus:border-amber-500'
                      : 'bg-white border-gray-300 focus:border-[#1A73E8]'
                  }`}
                />
                <button
                  onClick={handleSendReply}
                  disabled={sending || !draftText.trim() || hasBlockingRisk}
                  className={`px-4 py-2.5 rounded-lg text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed ${
                    composerMode === 'internal' ? 'bg-amber-700 hover:bg-amber-800' : 'bg-[#1A73E8] hover:bg-[#1557B0]'
                  }`}
                >
                  {hasBlockingRisk ? <Lock className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                  {sending ? 'Saving...' : composerMode === 'internal' ? 'Save Note' : 'Send'}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* ============================================================
          RIGHT PANE (4 cols): CASE INTELLIGENCE & PRECEDENTS
         ============================================================ */}
      <section className="lg:col-span-4 bg-white p-4 space-y-3.5 lg:h-full lg:min-h-0 overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
            Case Intelligence
          </h2>
          {activeCase && (
            <button
              onClick={() => onFeedback('flag_gap')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                activeCase.feedback?.flaggedGap
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Flag className="w-3 h-3" />
              {activeCase.feedback?.flaggedGap ? 'Gap Flagged' : 'Flag Knowledge Gap'}
            </button>
          )}
        </div>

        {/* 4 Repository Match Count Tiles */}
        <div className="grid grid-cols-4 gap-2 text-center text-xs">
          {(
            [
              ['buganizer', bugs.length, 'Buganizers', 'text-red-700', 'border-red-200'],
              ['playbook', playbooks.length, 'Playbooks', 'text-[#1A73E8]', 'border-blue-200'],
              ['active_vector', activeVectors.length, 'Active Cases', 'text-amber-700', 'border-amber-200'],
              ['resolved_vector', resolvedVectors.length, 'Resolved', 'text-emerald-700', 'border-emerald-200']
            ] as const
          ).map(([id, count, label, textCls, borderCls]) => (
            <button
              key={id}
              onClick={() => setKnowledgeFilter(knowledgeFilter === id ? 'all' : id)}
              className={`p-2 rounded-lg border cursor-pointer transition ${
                knowledgeFilter === id ? `bg-gray-50 ${borderCls} ring-1 ring-gray-300` : `bg-white ${borderCls} hover:bg-gray-50`
              }`}
            >
              <div className={`text-base font-bold tabular-nums ${textCls}`}>{count}</div>
              <div className="text-[10px] text-gray-600 font-medium">{label}</div>
            </button>
          ))}
        </div>

        {loadingIntel || !intelligence ? (
          <div className="p-6 text-center text-xs text-gray-500 border border-gray-200 rounded-lg">
            Analyzing diagnostic signals across repositories...
          </div>
        ) : (
          <>
            {intelligence.concurrentAlert.detected && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <Activity className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Active Peer Incident:</strong> {intelligence.concurrentAlert.message}
                </span>
              </div>
            )}

            {intelligence.isNovelIssue && (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900">
                <strong>Novel Issue Guardrail (&lt;50% confidence):</strong> No matching bug or historical fix found. Surfacing diagnostic data-collection protocol (PB-000).
              </div>
            )}

            {/* Executive Grounded Diagnosis Card */}
            <div className="p-3.5 rounded-lg bg-[#F8F9FA] border border-gray-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-gray-900">Grounded Diagnosis</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-gray-200 text-gray-700 tabular-nums">
                  {intelligence.topConfidence}% Top Match
                </span>
              </div>
              <p className="text-xs text-gray-700 leading-relaxed">{intelligence.synthesis.quickResolution}</p>
              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={handleInsertQuickResolution}
                  className="text-[11px] font-semibold text-[#1A73E8] hover:underline cursor-pointer"
                >
                  Apply Grounded Fix to Reply &rarr;
                </button>
                <button
                  onClick={() => {
                    if (intelligence.synthesis.internalTriageNote) {
                      navigator.clipboard?.writeText(intelligence.synthesis.internalTriageNote);
                      setCopiedNote(true);
                      setTimeout(() => setCopiedNote(false), 1800);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-gray-600 hover:text-gray-900 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  {copiedNote ? 'Copied Note' : 'Copy Internal Note'}
                </button>
              </div>
            </div>

            {/* Collapsible Stage 1 Signals */}
            <details className="bg-white border border-gray-200 rounded-lg p-3 text-xs">
              <summary className="cursor-pointer font-semibold text-gray-800 flex items-center gap-1.5 select-none">
                <SlidersHorizontal className="w-3.5 h-3.5 text-gray-500" />
                Diagnostic Signals ({intelligence.signals.component} · {intelligence.signals.version})
              </summary>
              <div className="mt-2.5 space-y-2">
                <div className="flex flex-wrap gap-1">
                  {intelligence.signals.symptoms.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-gray-100 text-[11px] text-gray-700">
                      {s}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    value={sigComp}
                    onChange={(e) => setSigComp(e.target.value)}
                    className="px-2 py-1 text-xs bg-white border border-gray-300 rounded"
                    placeholder="Component"
                  />
                  <input
                    value={sigVer}
                    onChange={(e) => setSigVer(e.target.value)}
                    className="px-2 py-1 text-xs bg-white border border-gray-300 rounded font-mono"
                    placeholder="Version"
                  />
                </div>
                <button
                  onClick={() => onRefreshIntelligence({ component: sigComp, version: sigVer })}
                  className="w-full py-1.5 rounded bg-gray-900 hover:bg-gray-800 text-white font-medium text-xs cursor-pointer"
                >
                  Re-Run Retrieval
                </button>
              </div>
            </details>

            {knowledgeFilter !== 'all' && (
              <div className="flex items-center justify-between text-[11px] text-gray-500">
                <span>Filtered repository</span>
                <button onClick={() => setKnowledgeFilter('all')} className="text-[#1A73E8] font-medium hover:underline cursor-pointer">
                  Show All
                </button>
              </div>
            )}

            {/* Precedent Cards */}
            <div className="space-y-2.5">
              {(knowledgeFilter === 'all' || knowledgeFilter === 'buganizer') &&
                bugs.map((bug: PrecedentMatch) => (
                  <div key={bug.id} className="p-3.5 rounded-lg bg-white border border-gray-200 border-l-[3px] border-l-red-600 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-red-700">
                          <Bug className="w-3 h-3" /> Buganizer
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-900">{bug.buganizerId || bug.id}</span>
                        <span className="font-mono text-[10px] text-gray-400">({bug.id})</span>
                      </div>
                      <span className="text-[11px] font-semibold text-gray-700 tabular-nums">{bug.confidence}%</span>
                    </div>
                    <div className="text-[12.5px] font-semibold text-gray-900">{bug.title}</div>
                    <div className="text-[11px] text-gray-500">
                      {bug.matchedReasons[0]} · <strong>{bug.status}</strong> ({bug.ownerTeam})
                    </div>
                    {bug.workaround && (
                      <div className="text-[11px] text-gray-700 bg-gray-50 p-2 rounded border border-gray-100">
                        <strong>Workaround:</strong> {bug.workaround}
                      </div>
                    )}
                  </div>
                ))}

              {(knowledgeFilter === 'all' || knowledgeFilter === 'playbook') &&
                playbooks.map((pb: PrecedentMatch) => (
                  <div key={pb.id} className="p-3.5 rounded-lg bg-white border border-gray-200 border-l-[3px] border-l-[#1A73E8] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-[#1A73E8]">
                          <BookOpen className="w-3 h-3" /> Playbook
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-900">{pb.id}</span>
                      </div>
                      <span className="text-[11px] font-semibold text-gray-700 tabular-nums">{pb.confidence}%</span>
                    </div>
                    <div className="text-[12.5px] font-semibold text-gray-900">{pb.title}</div>
                    {pb.steps && (
                      <ol className="list-decimal list-inside space-y-1 text-[11px] text-gray-700">
                        {pb.steps.slice(0, 3).map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    )}
                    <button
                      onClick={handleInsertQuickResolution}
                      className="text-[11px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                    >
                      Draft Grounded Reply
                    </button>
                  </div>
                ))}

              {(knowledgeFilter === 'all' || knowledgeFilter === 'active_vector') &&
                activeVectors.map((ac: PrecedentMatch) => (
                  <div key={ac.id} className="p-3.5 rounded-lg bg-white border border-gray-200 border-l-[3px] border-l-amber-500 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-800">
                          <Activity className="w-3 h-3" /> Active Vector
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-900">{ac.id}</span>
                      </div>
                      <span className="text-[11px] font-semibold text-gray-700 tabular-nums">{ac.confidence}%</span>
                    </div>
                    <div className="text-[12.5px] font-semibold text-gray-900">{ac.title}</div>
                    <div className="text-[11px] text-gray-500">
                      {ac.customerOrg} · {ac.version} · {ac.status}
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <button
                        onClick={() => onFeedback('link_duplicate', ac.id)}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded border cursor-pointer ${
                          activeCase?.feedback?.linkedDuplicateIds?.includes(ac.id)
                            ? 'bg-blue-50 text-[#1A73E8] border-blue-300'
                            : 'bg-white text-gray-600 border-gray-200'
                        }`}
                      >
                        <Link2 className="w-2.5 h-2.5" />
                        {activeCase?.feedback?.linkedDuplicateIds?.includes(ac.id) ? 'Linked' : 'Link Peer Case'}
                      </button>
                      <button
                        onClick={() => onSelectCase(ac.id)}
                        className="text-[11px] font-medium text-[#1A73E8] hover:underline cursor-pointer"
                      >
                        Open Case
                      </button>
                    </div>
                  </div>
                ))}

              {(knowledgeFilter === 'all' || knowledgeFilter === 'resolved_vector') &&
                resolvedVectors.map((rc: PrecedentMatch) => (
                  <div key={rc.id} className="p-3.5 rounded-lg bg-white border border-gray-200 border-l-[3px] border-l-emerald-600 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-emerald-700">
                          <History className="w-3 h-3" /> Resolved Vector
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-900">{rc.id}</span>
                        {rc.versionStatus === 'Version Drift' && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                            Version Drift ({rc.version})
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-gray-700 tabular-nums">{rc.confidence}%</span>
                    </div>
                    <div className="text-[12.5px] font-semibold text-gray-900">{rc.title}</div>
                    {rc.versionWarning && (
                      <div className="p-1.5 rounded bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                        {rc.versionWarning}
                      </div>
                    )}
                    <p className="text-[11px] text-gray-600">{rc.resolutionSummary}</p>
                    <div className="flex items-center justify-between text-[10px] text-gray-500">
                      <span>{rc.verified ? 'Confirmed Fix' : rc.resolutionStatus}</span>
                      <button
                        onClick={() => onFeedback('mark_helpful', rc.id)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border cursor-pointer ${
                          activeCase?.feedback?.helpfulIds?.includes(rc.id)
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                            : 'bg-white text-gray-600 border-gray-200'
                        }`}
                      >
                        <ThumbsUp className="w-2.5 h-2.5" /> Helpful
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
