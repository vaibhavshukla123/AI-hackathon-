import type { CaseIntelligenceResult, CustomerGuardianEvaluation, GuardianEvaluation, WorkspacePayload } from './types';

async function request<T>(url: string, personaId: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-persona': personaId,
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & { details?: unknown };
    err.details = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getWorkspace: (personaId: string) => request<WorkspacePayload>('/api/workspace', personaId),
  resetWorkspace: (personaId: string) => request<{ ok: boolean }>('/api/workspace/reset', personaId, { method: 'POST' }),
  createCase: (personaId: string, payload: Record<string, string>) =>
    request<{ case: unknown; createdAlert: unknown }>('/api/cases', personaId, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  runIntelligence: (personaId: string, caseId: string, overrideSignals?: Record<string, string>) =>
    request<CaseIntelligenceResult>(`/api/cases/${caseId}/intelligence`, personaId, {
      method: 'POST',
      body: JSON.stringify(overrideSignals ? { overrideSignals } : {})
    }),
  sendFeedback: (personaId: string, caseId: string, action: string, targetId?: string) =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/feedback`, personaId, {
      method: 'POST',
      body: JSON.stringify({ action, targetId })
    }),
  updateCaseStatus: (personaId: string, caseId: string, status: string, reason = '') =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/status`, personaId, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason })
    }),
  reassignCase: (personaId: string, caseId: string, newTsrId: string, notes = '') =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/reassign`, personaId, {
      method: 'POST',
      body: JSON.stringify({ newTsrId, notes })
    }),
  addInternalNote: (personaId: string, caseId: string, body: string) =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/internal-notes`, personaId, {
      method: 'POST',
      body: JSON.stringify({ body })
    }),
  customerResolution: (
    personaId: string,
    caseId: string,
    action: 'confirm_resolved' | 'reopen',
    csat?: string,
    comment?: string
  ) =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/customer-resolution`, personaId, {
      method: 'POST',
      body: JSON.stringify({ action, csat, comment })
    }),
  snoozeAlert: (personaId: string, alertId: string) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/snooze`, personaId, { method: 'POST' }),
  postMessage: (personaId: string, caseId: string, body: string) =>
    request<{ ok: boolean; alertAction: string; analysis: unknown }>(`/api/cases/${caseId}/messages`, personaId, {
      method: 'POST',
      body: JSON.stringify({ body })
    }),
  sendTyping: (personaId: string, caseId: string, isTyping: boolean) =>
    request<{ ok: boolean }>(`/api/cases/${caseId}/typing`, personaId, {
      method: 'POST',
      body: JSON.stringify({ isTyping })
    }),
  getAlertSlots: (personaId: string, alertId: string) =>
    request<{ slots: { startTime: string; endTime: string; available: boolean; label: string }[] }>(
      `/api/alerts/${alertId}/slots`,
      personaId
    ),
  updateDraftAlert: (
    personaId: string,
    alertId: string,
    payload: { startTime?: string; endTime?: string; slotLabel?: string; title?: string; agenda?: string }
  ) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/draft`, personaId, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),
  dismissAlert: (personaId: string, alertId: string, reason?: string) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/dismiss`, personaId, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),
  approveMeet: (
    personaId: string,
    alertId: string,
    slot?: { startTime?: string; endTime?: string; slotLabel?: string; title?: string }
  ) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/approve-meet`, personaId, {
      method: 'POST',
      body: JSON.stringify(slot || {})
    }),
  escalateAlert: (personaId: string, alertId: string) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/escalate`, personaId, { method: 'POST' }),
  reassignAlert: (personaId: string, alertId: string, newTsrId: string) =>
    request<{ ok: boolean }>(`/api/alerts/${alertId}/reassign`, personaId, {
      method: 'POST',
      body: JSON.stringify({ newTsrId })
    }),
  createCalendarEvent: (
    personaId: string,
    payload: { title: string; attendees: string[]; startTime?: string; endTime?: string; caseId?: string | null }
  ) =>
    request<{ ok: boolean; autoResolvedAlerts: { alertId: string; methodLabel: string }[] }>('/api/calendar/events', personaId, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),
  generateAiDraft: (personaId: string, caseId: string, promptText: string) =>
    request<{ draftText: string; evaluation: GuardianEvaluation }>('/api/guardian/generate-draft', personaId, {
      method: 'POST',
      body: JSON.stringify({ caseId, promptText })
    }),
  evaluateGuardian: (personaId: string, caseId: string, promptText: string, draftText: string) =>
    request<GuardianEvaluation>('/api/guardian/evaluate', personaId, {
      method: 'POST',
      body: JSON.stringify({ caseId, promptText, draftText })
    }),
  redactText: (personaId: string, draftText: string) =>
    request<{ redactedText: string }>('/api/guardian/redact', personaId, {
      method: 'POST',
      body: JSON.stringify({ draftText })
    }),
  evaluateCustomerGuardian: (personaId: string, text: string, title = '', isNewCase = false) =>
    request<CustomerGuardianEvaluation>('/api/guardian/evaluate-customer', personaId, {
      method: 'POST',
      body: JSON.stringify({ text, title, isNewCase })
    }),
  sanitizeCustomerText: (personaId: string, text: string) =>
    request<{ sanitizedText: string }>('/api/guardian/sanitize-customer', personaId, {
      method: 'POST',
      body: JSON.stringify({ text })
    }),
  requestVerification: (personaId: string, caseId: string, promptText: string, draftText: string) =>
    request<{ ok: boolean; item: { id: string } }>('/api/guardian/request-verification', personaId, {
      method: 'POST',
      body: JSON.stringify({ caseId, promptText, draftText })
    }),
  decideVerification: (
    personaId: string,
    itemId: string,
    decision: 'Approved' | 'Changes Requested',
    reviewerNotes: string,
    approvedText?: string
  ) =>
    request<{ ok: boolean }>(`/api/guardian/verification/${itemId}/decide`, personaId, {
      method: 'POST',
      body: JSON.stringify({ decision, reviewerNotes, approvedText })
    }),
  deliverResponse: (personaId: string, caseId: string, promptText: string, draftText: string, autoBotReply = true) =>
    request<{ ok: boolean; botMessage?: { body: string } | null }>('/api/guardian/deliver', personaId, {
      method: 'POST',
      body: JSON.stringify({ caseId, promptText, draftText, autoBotReply })
    })
};
