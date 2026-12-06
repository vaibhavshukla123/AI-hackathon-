import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Send,
  Video,
  Plus,
  Clock,
  MessageSquare,
  Mail,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  PhoneCall,
  ThumbsUp,
  RotateCcw
} from 'lucide-react';
import type { CustomerGuardianEvaluation, SupportCase, WorkspacePayload } from '../types';

interface CustomerPortalViewProps {
  workspace: WorkspacePayload;
  selectedCaseId: string;
  typingActor: string | null;
  onSelectCase: (caseId: string) => void;
  onSendMessage: (caseId: string, body: string) => Promise<void>;
  onSendTyping: (caseId: string, isTyping: boolean) => void;
  onCreateCase: (payload: Record<string, string>) => Promise<void>;
  onCustomerResolution: (
    caseId: string,
    action: 'confirm_resolved' | 'reopen',
    csat?: string,
    comment?: string
  ) => Promise<void>;
  onEvaluateCustomer: (text: string, title?: string, isNewCase?: boolean) => Promise<CustomerGuardianEvaluation>;
  onSanitizeCustomer: (text: string) => Promise<string>;
  onGetAlertSlots: (alertId: string) => Promise<{ startTime: string; endTime: string; available: boolean; label: string }[]>;
  onUpdateDraftAlert: (
    alertId: string,
    payload: { startTime?: string; endTime?: string; slotLabel?: string; title?: string }
  ) => Promise<void>;
  onApproveMeet: (
    alertId: string,
    slot?: { startTime?: string; endTime?: string; slotLabel?: string; title?: string }
  ) => Promise<void>;
  onDismissAlert: (alertId: string) => Promise<void>;
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  workspace,
  selectedCaseId,
  typingActor,
  onSelectCase,
  onSendMessage,
  onSendTyping,
  onCreateCase,
  onCustomerResolution,
  onEvaluateCustomer,
  onSanitizeCustomer,
  onGetAlertSlots,
  onUpdateDraftAlert,
  onApproveMeet,
  onDismissAlert
}) => {
  const [mode, setMode] = useState<'chat' | 'raise'>('chat');
  const [replyText, setReplyText] = useState('');
  const [replyGuard, setReplyGuard] = useState<CustomerGuardianEvaluation | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newChannel, setNewChannel] = useState<'chat' | 'email'>('chat');
  const [newCategory, setNewCategory] = useState('Errors (500 Family)');
  const [newSeverity, setNewSeverity] = useState('P2');
  const [newVersion, setNewVersion] = useState('v4.2');
  const [caseGuard, setCaseGuard] = useState<CustomerGuardianEvaluation | null>(null);
  const [creating, setCreating] = useState(false);

  const [editingSlot, setEditingSlot] = useState(false);
  const [slots, setSlots] = useState<{ startTime: string; endTime: string; available: boolean; label: string }[]>([]);
  const [slotIdx, setSlotIdx] = useState(0);
  const [approvingMeet, setApprovingMeet] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const activeCase: SupportCase | undefined =
    workspace.cases.find((c) => c.id === selectedCaseId) || workspace.cases[0];
  const caseMeetingDraft = workspace.callbackAlerts.find((a) => a.caseId === activeCase?.id);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeCase?.id, activeCase?.thread?.length, typingActor]);

  useEffect(() => {
    if (!replyText.trim()) {
      setReplyGuard(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await onEvaluateCustomer(replyText, '', false);
        if (!cancelled) setReplyGuard(res);
      } catch {
        // ignore
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [replyText]);

  useEffect(() => {
    if (mode !== 'raise') return;
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await onEvaluateCustomer(newDesc, newTitle, true);
        if (!cancelled) setCaseGuard(res);
      } catch {
        // ignore
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [mode, newTitle, newDesc]);

  const handleTypingChange = (val: string) => {
    setReplyText(val);
    if (!activeCase) return;
    onSendTyping(activeCase.id, val.trim().length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      onSendTyping(activeCase.id, false);
    }, 2000);
  };

  const handleSend = async (textOverride?: string) => {
    const content = (textOverride ?? replyText).trim();
    if (!content || !activeCase) return;
    setSending(true);
    setSendError(null);
    onSendTyping(activeCase.id, false);
    try {
      await onSendMessage(activeCase.id, content);
      if (!textOverride) {
        setReplyText('');
        setReplyGuard(null);
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Blocked by security safeguard.');
    } finally {
      setSending(false);
    }
  };

  const handleRaiseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDesc.trim()) return;
    setCreating(true);
    setSendError(null);
    try {
      await onCreateCase({
        title: newTitle,
        description: newDesc,
        category: newCategory,
        channelType: newChannel,
        version: newVersion,
        environment: 'Enterprise Cloud Workspace',
        severity: newSeverity
      });
      setNewTitle('');
      setNewDesc('');
      setMode('chat');
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Submission blocked by security safeguard.');
    } finally {
      setCreating(false);
    }
  };

  const showResolutionPrompt =
    activeCase &&
    !activeCase.resolutionConfirmedByCustomer &&
    ['Resolved', 'Verified Reply Sent'].includes(activeCase.status);

  return (
    <div className="max-w-6xl w-full mx-auto px-5 py-6 space-y-5">
      {/* Help Center Summary Header */}
      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-gray-900 tracking-tight">
            Welcome back, {workspace.persona.name}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {workspace.persona.org} · Manage active tickets, approve Google Meet callbacks, and chat live with support engineers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-4 px-4 py-2 rounded-lg bg-gray-50 border border-gray-200 text-xs">
            <div>
              <span className="text-gray-500">Tickets</span>{' '}
              <strong className="text-gray-900 tabular-nums">{workspace.cases.length}</strong>
            </div>
            <div className="h-4 w-px bg-gray-200" />
            <div>
              <span className="text-gray-500">Scheduled Meets</span>{' '}
              <strong className="text-[#1A73E8] tabular-nums">{workspace.calendarEvents.length}</strong>
            </div>
          </div>

          <button
            onClick={() => setMode(mode === 'raise' ? 'chat' : 'raise')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold cursor-pointer transition shadow-xs"
          >
            {mode === 'raise' ? (
              <>
                <ArrowLeft className="w-4 h-4" />
                Back to Tickets
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                New Support Ticket
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Tickets & Meetings */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-gray-800">Your Support Tickets</h2>
              <span className="text-[11px] text-gray-500 tabular-nums">{workspace.cases.length} total</span>
            </div>
            <div className="divide-y divide-gray-100 max-h-[380px] overflow-y-auto">
              {workspace.cases.map((c) => {
                const selected = mode === 'chat' && activeCase?.id === c.id;
                const isChat = (c.channelType || 'email') === 'chat';
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      onSelectCase(c.id);
                      setMode('chat');
                    }}
                    className={`w-full text-left px-4 py-3.5 transition cursor-pointer ${
                      selected ? 'bg-[#EEF4FF] border-l-[3px] border-l-[#1A73E8]' : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-gray-900">{c.id}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500">
                        {isChat ? <MessageSquare className="w-3 h-3 text-emerald-600" /> : <Mail className="w-3 h-3 text-gray-400" />}
                        {isChat ? 'Live Chat' : 'Email'}
                      </span>
                    </div>
                    <div className="text-[13px] font-medium text-gray-900 mt-1 line-clamp-2 leading-snug">{c.title}</div>
                    <div className="text-[11px] text-gray-500 mt-1.5 flex justify-between">
                      <span>{c.component}</span>
                      <span
                        className={`font-medium ${
                          c.status.startsWith('Closed') ? 'text-emerald-700' : 'text-gray-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upcoming Google Meets */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
            <h3 className="text-xs font-semibold text-gray-800 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#1A73E8]" />
              Scheduled Google Meets
            </h3>
            {workspace.calendarEvents.length === 0 ? (
              <p className="text-xs text-gray-500">No upcoming meetings scheduled.</p>
            ) : (
              <div className="space-y-2">
                {workspace.calendarEvents.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-white border border-gray-200 flex flex-col items-center justify-center shrink-0">
                      <span className="text-[9px] font-bold uppercase text-[#1A73E8]">DEC</span>
                      <span className="text-xs font-bold text-gray-900 leading-none">6</span>
                    </div>
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 truncate">{ev.title}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      {ev.meetLink && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#1A73E8] font-mono">
                          <Video className="w-3 h-3" />
                          {ev.meetLink}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* Right Main Area */}
        <section className="lg:col-span-8">
          {mode === 'raise' ? (
            <form onSubmit={handleRaiseSubmit} className="bg-white border border-gray-200 rounded-xl p-6 space-y-4 shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
              <div className="border-b border-gray-200 pb-3">
                <h2 className="text-base font-semibold text-gray-900">Submit a Support Ticket</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Start a live chat or email ticket. Sensitive credentials or API keys are detected before logging.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Channel</label>
                  <select
                    value={newChannel}
                    onChange={(e) => setNewChannel(e.target.value as 'chat' | 'email')}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-gray-300 rounded-lg"
                  >
                    <option value="chat">Live Chat</option>
                    <option value="email">Email</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-gray-300 rounded-lg"
                  >
                    <option>Errors (300 Family)</option>
                    <option>Errors (400 Family)</option>
                    <option>Errors (500 Family)</option>
                    <option>Billing Queries</option>
                    <option>Feature Requests</option>
                    <option>Model Armor</option>
                    <option>MCP / Skills / Agents</option>
                    <option>NotebookLM</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Severity</label>
                  <select
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-gray-300 rounded-lg"
                  >
                    <option value="P1">P1 — Critical</option>
                    <option value="P2">P2 — High</option>
                    <option value="P3">P3 — Standard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Product Version</label>
                  <input
                    value={newVersion}
                    onChange={(e) => setNewVersion(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-gray-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Subject *</label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Brief summary of the issue"
                  className="w-full px-3 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Description *</label>
                <textarea
                  required
                  rows={5}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe what happened, error codes, or ask for a Google Meet callback..."
                  className="w-full p-3 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                />
              </div>

              {caseGuard && (caseGuard.risks.length > 0 || caseGuard.suggestions.length > 0) && (
                <div
                  className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                    caseGuard.safeToSend ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {caseGuard.risks.map((r, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <div>
                        <strong>{r.title}:</strong> {r.detail} {r.guidance}
                      </div>
                    </div>
                  ))}
                  {caseGuard.suggestions.map((s, i) => (
                    <div key={i} className="text-[11px] text-amber-800">{s}</div>
                  ))}
                  {!caseGuard.safeToSend && (
                    <button
                      type="button"
                      onClick={async () => {
                        const cleaned = await onSanitizeCustomer(newDesc);
                        setNewDesc(cleaned);
                      }}
                      className="px-2.5 py-1 rounded bg-red-700 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Redact Sensitive Data
                    </button>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setMode('chat')}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || (caseGuard ? !caseGuard.safeToSend : false)}
                  className="px-5 py-2 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold cursor-pointer disabled:bg-gray-200 disabled:text-gray-500"
                >
                  {creating ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          ) : activeCase ? (
            <div className="bg-white border border-gray-200 rounded-xl flex flex-col h-[640px] shadow-[0_1px_2px_rgba(16,24,40,0.03)]">
              {/* Ticket Header */}
              <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-gray-900">{activeCase.id}</span>
                    <span className="text-xs text-gray-400">·</span>
                    <span className="text-xs text-gray-600">{activeCase.component} ({activeCase.version})</span>
                  </div>
                  <h2 className="text-sm font-semibold text-gray-900 truncate mt-0.5">{activeCase.title}</h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleSend('Yes, please schedule a Google Meet today to walk through this.')}
                    disabled={sending}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-medium cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-[#1A73E8]" />
                    Request Meet Call
                  </button>
                  <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 text-xs font-medium">
                    {activeCase.status}
                  </span>
                </div>
              </div>

              {/* Dual-Side Meeting Request Draft Card */}
              {caseMeetingDraft && (
                <div className="px-5 py-3 border-b border-gray-200 bg-[#F8FAFF] shrink-0">
                  <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2 shadow-2xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-md bg-blue-50 border border-blue-200 text-[#1A73E8] flex items-center justify-center shrink-0">
                          <Video className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-gray-900">
                            {caseMeetingDraft.status === 'Resolved'
                              ? 'Google Meet Request Sent & Confirmed'
                              : caseMeetingDraft.status === 'Dismissed' || caseMeetingDraft.status === 'Cancelled (Mutual Agreement)'
                                ? 'Meeting Request Cancelled'
                                : caseMeetingDraft.draftInvite?.title || `Meeting Draft: ${caseMeetingDraft.caseId}`}
                          </div>
                          <div className="text-[11px] text-gray-600">
                            {caseMeetingDraft.status === 'Resolved' ? (
                              <span>
                                Approved by <strong>{caseMeetingDraft.approvedBy}</strong> ·{' '}
                                <span className="font-mono text-[#1A73E8]">{caseMeetingDraft.meetLink}</span>
                              </span>
                            ) : (
                              <span>
                                Proposed Slot: <strong>{caseMeetingDraft.draftInvite?.slotLabel || caseMeetingDraft.proposedSlot?.label}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {caseMeetingDraft.status === 'Draft Ready' && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            disabled={approvingMeet}
                            onClick={async () => {
                              setApprovingMeet(true);
                              try {
                                await onApproveMeet(caseMeetingDraft.id);
                                setEditingSlot(false);
                              } finally {
                                setApprovingMeet(false);
                              }
                            }}
                            className="px-3 py-1.5 rounded-md bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {approvingMeet ? 'Sending...' : 'Approve & Send Meeting Request'}
                          </button>
                          <button
                            onClick={async () => {
                              if (editingSlot) {
                                setEditingSlot(false);
                                return;
                              }
                              const list = await onGetAlertSlots(caseMeetingDraft.id);
                              setSlots(list);
                              const idx = list.findIndex((s) => s.available);
                              setSlotIdx(idx >= 0 ? idx : 0);
                              setEditingSlot(true);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer"
                          >
                            Edit Slot
                          </button>
                          <button
                            onClick={() => onDismissAlert(caseMeetingDraft.id)}
                            className="px-2.5 py-1.5 rounded-md bg-white border border-gray-200 hover:bg-gray-50 text-gray-500 text-[11px] font-medium cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>

                    {editingSlot && slots.length > 0 && caseMeetingDraft.status === 'Draft Ready' && (
                      <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Customer Meeting Slot"
                          value={slotIdx}
                          onChange={(e) => setSlotIdx(Number(e.target.value))}
                          className="flex-1 px-2.5 py-1.5 text-[11px] bg-white border border-gray-300 rounded-md"
                        >
                          {slots.map((sl, i) => (
                            <option key={i} value={i}>
                              {sl.label}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={async () => {
                            const chosen = slots[slotIdx];
                            await onUpdateDraftAlert(caseMeetingDraft.id, {
                              startTime: chosen.startTime,
                              endTime: chosen.endTime,
                              slotLabel: chosen.label
                            });
                            setEditingSlot(false);
                          }}
                          className="px-3 py-1.5 rounded-md bg-gray-900 text-white text-[11px] font-medium cursor-pointer"
                        >
                          Save Draft Slot
                        </button>
                        <button
                          onClick={async () => {
                            const chosen = slots[slotIdx];
                            await onApproveMeet(caseMeetingDraft.id, {
                              startTime: chosen.startTime,
                              endTime: chosen.endTime,
                              slotLabel: chosen.label
                            });
                            setEditingSlot(false);
                          }}
                          className="px-3 py-1.5 rounded-md bg-[#1A73E8] text-white text-[11px] font-medium cursor-pointer"
                        >
                          Approve &amp; Send
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Customer Resolution Confirmation & CSAT Banner */}
              {showResolutionPrompt && (
                <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
                  <span className="font-medium text-emerald-950">
                    Support has shared a verified resolution. Did this resolve your issue?
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onCustomerResolution(activeCase.id, 'confirm_resolved', 'Positive')}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <ThumbsUp className="w-3 h-3" />
                      Confirm Resolved
                    </button>
                    <button
                      onClick={() => onCustomerResolution(activeCase.id, 'reopen')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 text-[11px] font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Still Need Help
                    </button>
                  </div>
                </div>
              )}

              {/* Messenger Thread */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5 bg-[#F8F9FA]">
                {activeCase.thread.map((msg) => {
                  const isCustomer = msg.senderRole === 'customer';
                  const initials = msg.senderName
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  return (
                    <div key={msg.id} className={`flex items-end gap-2.5 ${isCustomer ? 'justify-end' : 'justify-start'}`}>
                      {!isCustomer && (
                        <div className="w-7 h-7 rounded-full bg-[#1A73E8] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                      )}
                      <div
                        className={`max-w-[78%] px-4 py-3 rounded-xl border text-[12.5px] shadow-2xs ${
                          isCustomer
                            ? 'bg-[#E8F0FE] border-[#D2E3FC] text-gray-900 rounded-br-xs'
                            : 'bg-white border-gray-200 text-gray-800 rounded-bl-xs'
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
                      {isCustomer && (
                        <div className="w-7 h-7 rounded-full bg-gray-700 text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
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

              {/* Composer */}
              <div className="p-4 border-t border-gray-200 bg-white space-y-2 shrink-0 rounded-b-xl">
                {replyGuard && !replyGuard.safeToSend && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-center justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                      <span>
                        <strong>{replyGuard.risks[0]?.title}:</strong> {replyGuard.risks[0]?.detail}
                      </span>
                    </div>
                    <button
                      onClick={async () => {
                        const cleaned = await onSanitizeCustomer(replyText);
                        setReplyText(cleaned);
                      }}
                      className="px-2.5 py-1 rounded bg-red-700 text-white text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      Redact Secrets
                    </button>
                  </div>
                )}

                {sendError && (
                  <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{sendError}</div>
                )}

                <div className="flex gap-2.5 items-end">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if ((!replyGuard || replyGuard.safeToSend) && replyText.trim()) handleSend();
                      }
                    }}
                    placeholder="Write a message to support (Enter to send)..."
                    className="flex-1 p-2.5 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:border-[#1A73E8]"
                  />
                  <button
                    onClick={() => handleSend()}
                    disabled={sending || !replyText.trim() || (replyGuard ? !replyGuard.safeToSend : false)}
                    className="px-4 py-2.5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-xs text-gray-500">
              Select a ticket or submit a new one.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
