import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { CaseIntelligenceResult, WorkspacePayload } from './types';
import { TopBar, type AgentTopTab } from './components/TopBar';
import { VectorConsoleView } from './components/VectorConsoleView';
import { CustomerPortalView } from './components/CustomerPortalView';
import { WorkspaceSimView } from './components/WorkspaceSimView';
import { GovernanceMatricesView } from './components/GovernanceMatricesView';
import { NewCaseModal } from './components/NewCaseModal';

function getInitialPersonaFromUrl(): string {
  try {
    if (window.location.pathname.startsWith('/customer')) return 'cust-maya';
    const param = new URLSearchParams(window.location.search).get('persona');
    if (param && ['cust-maya', 'tsr-arjun', 'lead-priya', 'customer', 'tsr', 'team_lead'].includes(param)) {
      if (param === 'customer') return 'cust-maya';
      if (param === 'tsr') return 'tsr-arjun';
      if (param === 'team_lead') return 'lead-priya';
      return param;
    }
  } catch {
    // ignore
  }
  return 'tsr-arjun';
}

export function App() {
  const [personaId, setPersonaId] = useState<string>(getInitialPersonaFromUrl);
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string>('CASE-9201');
  const [activeTab, setActiveTab] = useState<AgentTopTab>('console');
  const [intelligence, setIntelligence] = useState<CaseIntelligenceResult | null>(null);
  const [loadingIntel, setLoadingIntel] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [typingByCase, setTypingByCase] = useState<Record<string, string | null>>({});

  const selectedCaseIdRef = useRef(selectedCaseId);
  selectedCaseIdRef.current = selectedCaseId;

  const loadWorkspace = useCallback(async (targetPersona = personaId) => {
    try {
      setBannerError(null);
      const data = await api.getWorkspace(targetPersona);
      setWorkspace(data);
      setSelectedCaseId((prev) => {
        if (data.cases.some((c) => c.id === prev)) return prev;
        return data.cases[0]?.id || '';
      });
      return data;
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load workspace.');
      return null;
    }
  }, [personaId]);

  const fetchIntelligence = useCallback(
    async (caseId: string, overrideSignals?: Record<string, string>, targetPersona = personaId) => {
      if (!caseId || targetPersona === 'cust-maya') return;
      setLoadingIntel(true);
      try {
        const res = await api.runIntelligence(targetPersona, caseId, overrideSignals);
        setIntelligence(res);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Failed to run Case Intelligence.');
      } finally {
        setLoadingIntel(false);
      }
    },
    [personaId]
  );

  useEffect(() => {
    loadWorkspace(personaId);
  }, [personaId]);

  useEffect(() => {
    if (workspace && workspace.persona.id === personaId && workspace.persona.role !== 'customer' && selectedCaseId) {
      fetchIntelligence(selectedCaseId, undefined, personaId);
    }
  }, [selectedCaseId, workspace?.persona.id, workspace?.persona.role, personaId]);

  // Stable SSE Live Sync per personaId (workspace updates + live typing indicator)
  useEffect(() => {
    const es = new EventSource('/api/stream');
    es.addEventListener('connected', () => setLiveConnected(true));
    es.addEventListener('workspace_update', async (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data || '{}');
        const updated = await loadWorkspace(personaId);
        if (updated && updated.persona.role !== 'customer') {
          const targetId = payload.caseId || selectedCaseIdRef.current;
          if (targetId && updated.cases.some((c) => c.id === targetId)) {
            fetchIntelligence(targetId, undefined, personaId);
          }
        }
      } catch {
        // ignore parse errors
      }
    });
    es.addEventListener('typing_update', (evt) => {
      try {
        const payload = JSON.parse((evt as MessageEvent).data || '{}') as {
          caseId: string;
          senderRole: 'customer' | 'tsr';
          senderName: string;
          isTyping: boolean;
        };
        const myRole = personaId === 'cust-maya' ? 'customer' : 'tsr';
        if (payload.senderRole !== myRole && payload.caseId) {
          setTypingByCase((prev) => ({
            ...prev,
            [payload.caseId]: payload.isTyping ? payload.senderName : null
          }));
        }
      } catch {
        // ignore
      }
    });
    es.onerror = () => setLiveConnected(false);
    return () => {
      es.close();
      setLiveConnected(false);
    };
  }, [personaId, loadWorkspace, fetchIntelligence]);

  const handleSelectPersona = async (nextPersonaId: string) => {
    setBannerError(null);
    setPersonaId(nextPersonaId);
    const data = await api.getWorkspace(nextPersonaId);
    setWorkspace(data);
    if (data.persona.role === 'customer') {
      setIntelligence(null);
    } else {
      setActiveTab('console');
    }
    if (!data.cases.some((c) => c.id === selectedCaseId)) {
      setSelectedCaseId(data.cases[0]?.id || '');
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetWorkspace(personaId);
      const fresh = await loadWorkspace(personaId);
      if (fresh && fresh.persona.role !== 'customer' && fresh.cases[0]) {
        setSelectedCaseId('CASE-9201');
        await fetchIntelligence('CASE-9201', undefined, personaId);
      }
    } finally {
      setResetting(false);
    }
  };

  const handleCreateCase = async (payload: Record<string, string>) => {
    const res = await api.createCase(personaId, payload);
    const created = res.case as { id: string };
    await loadWorkspace(personaId);
    if (created?.id) {
      setSelectedCaseId(created.id);
    }
  };

  if (!workspace) {
    return (
      <div className="min-h-screen bg-[#F4F5F7] flex items-center justify-center text-xs text-gray-500">
        Loading Meridian Support...
      </div>
    );
  }

  const isConsoleLockedHeight = workspace.persona.role !== 'customer' && activeTab === 'console';
  const activeTypingActor = typingByCase[selectedCaseId] || null;

  return (
    <div
      className={`bg-[#F4F5F7] text-gray-900 flex flex-col ${
        isConsoleLockedHeight ? 'min-h-screen lg:h-screen lg:overflow-hidden' : 'min-h-screen'
      }`}
    >
      <TopBar
        persona={workspace.persona}
        cases={workspace.cases}
        callbackAlerts={workspace.callbackAlerts}
        verificationQueue={workspace.verificationQueue}
        activeTab={activeTab}
        liveConnected={liveConnected}
        onSelectTab={setActiveTab}
        onSelectPersona={handleSelectPersona}
        onResetDemo={handleResetDemo}
        resetting={resetting}
      />

      {bannerError && (
        <div className="max-w-[1600px] w-full mx-auto px-4 pt-3">
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between">
            <span>{bannerError}</span>
            <button onClick={() => setBannerError(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {workspace.persona.role === 'customer' ? (
        <main className="flex-1">
          <CustomerPortalView
            workspace={workspace}
            selectedCaseId={selectedCaseId}
            typingActor={activeTypingActor}
            onSelectCase={setSelectedCaseId}
            onSendMessage={async (caseId, body) => {
              await api.postMessage(personaId, caseId, body);
              await loadWorkspace(personaId);
            }}
            onSendTyping={(caseId, isTyping) => {
              api.sendTyping(personaId, caseId, isTyping).catch(() => {});
            }}
            onCreateCase={handleCreateCase}
            onCustomerResolution={async (caseId, action, csat, comment) => {
              await api.customerResolution(personaId, caseId, action, csat, comment);
              await loadWorkspace(personaId);
            }}
            onEvaluateCustomer={(text, title, isNewCase) =>
              api.evaluateCustomerGuardian(personaId, text, title, isNewCase)
            }
            onSanitizeCustomer={async (text) => {
              const res = await api.sanitizeCustomerText(personaId, text);
              return res.sanitizedText;
            }}
            onGetAlertSlots={async (alertId) => {
              const res = await api.getAlertSlots(personaId, alertId);
              return res.slots;
            }}
            onUpdateDraftAlert={async (alertId, payload) => {
              await api.updateDraftAlert(personaId, alertId, payload);
              await loadWorkspace(personaId);
            }}
            onApproveMeet={async (alertId, slot) => {
              await api.approveMeet(personaId, alertId, slot);
              await loadWorkspace(personaId);
            }}
            onDismissAlert={async (alertId) => {
              await api.dismissAlert(personaId, alertId);
              await loadWorkspace(personaId);
            }}
          />
        </main>
      ) : (
        <main className={`flex-1 ${isConsoleLockedHeight ? 'lg:min-h-0 lg:overflow-hidden' : ''}`}>
          {activeTab === 'console' && (
            <VectorConsoleView
              workspace={workspace}
              selectedCaseId={selectedCaseId}
              intelligence={intelligence}
              loadingIntel={loadingIntel}
              typingActor={activeTypingActor}
              onSelectCase={(id) => setSelectedCaseId(id)}
              onRefreshIntelligence={async (overrideSignals) => {
                await fetchIntelligence(selectedCaseId, overrideSignals, personaId);
                await loadWorkspace(personaId);
              }}
              onUpdateStatus={async (caseId, status, reason) => {
                await api.updateCaseStatus(personaId, caseId, status, reason);
                await loadWorkspace(personaId);
              }}
              onReassignCase={async (caseId, newTsrId, notes) => {
                await api.reassignCase(personaId, caseId, newTsrId, notes);
                await loadWorkspace(personaId);
              }}
              onAddInternalNote={async (caseId, body) => {
                await api.addInternalNote(personaId, caseId, body);
                await loadWorkspace(personaId);
              }}
              onFeedback={async (action, targetId) => {
                await api.sendFeedback(personaId, selectedCaseId, action, targetId);
                await loadWorkspace(personaId);
              }}
              onSendTyping={(caseId, isTyping) => {
                api.sendTyping(personaId, caseId, isTyping).catch(() => {});
              }}
              onGetAlertSlots={async (alertId) => {
                const res = await api.getAlertSlots(personaId, alertId);
                return res.slots;
              }}
              onUpdateDraftAlert={async (alertId, payload) => {
                await api.updateDraftAlert(personaId, alertId, payload);
                await loadWorkspace(personaId);
              }}
              onApproveMeet={async (alertId, slot) => {
                await api.approveMeet(personaId, alertId, slot);
                await loadWorkspace(personaId);
              }}
              onSnoozeAlert={async (alertId) => {
                await api.snoozeAlert(personaId, alertId);
                await loadWorkspace(personaId);
              }}
              onDismissAlert={async (alertId) => {
                await api.dismissAlert(personaId, alertId);
                await loadWorkspace(personaId);
              }}
              onEscalateAlert={async (alertId) => {
                await api.escalateAlert(personaId, alertId);
                await loadWorkspace(personaId);
              }}
              onReassignAlert={async (alertId, newTsrId) => {
                await api.reassignAlert(personaId, alertId, newTsrId);
                await loadWorkspace(personaId);
              }}
              onGenerateAiDraft={(caseId, promptText) =>
                api.generateAiDraft(personaId, caseId, promptText)
              }
              onEvaluateGuardian={(caseId, promptText, draftText) =>
                api.evaluateGuardian(personaId, caseId, promptText, draftText)
              }
              onRedactText={async (draftText) => {
                const res = await api.redactText(personaId, draftText);
                return res.redactedText;
              }}
              onRequestVerification={async (caseId, promptText, draftText) => {
                await api.requestVerification(personaId, caseId, promptText, draftText);
                await loadWorkspace(personaId);
              }}
              onDecideVerification={async (itemId, decision, reviewerNotes, approvedText) => {
                await api.decideVerification(personaId, itemId, decision, reviewerNotes, approvedText);
                await loadWorkspace(personaId);
              }}
              onDeliverVerified={async (caseId, promptText, draftText, autoBotReply) => {
                await api.deliverResponse(personaId, caseId, promptText, draftText, autoBotReply);
                await loadWorkspace(personaId);
              }}
              onOpenNewCase={() => setNewCaseOpen(true)}
            />
          )}

          {activeTab === 'workspace_sim' && (
            <div className="max-w-6xl mx-auto p-5">
              <WorkspaceSimView
                workspace={workspace}
                onCreateCalendarEvent={async (payload) => {
                  const res = await api.createCalendarEvent(personaId, payload);
                  await loadWorkspace(personaId);
                  return res;
                }}
                onApproveMeet={async (alertId) => {
                  await api.approveMeet(personaId, alertId);
                  await loadWorkspace(personaId);
                }}
              />
            </div>
          )}

          {activeTab === 'matrices' && (
            <div className="max-w-6xl mx-auto p-5">
              <GovernanceMatricesView />
            </div>
          )}
        </main>
      )}

      <NewCaseModal
        open={newCaseOpen}
        role={workspace.persona.role}
        onClose={() => setNewCaseOpen(false)}
        onCreate={handleCreateCase}
        onEvaluateCustomer={(text, title, isNewCase) =>
          api.evaluateCustomerGuardian(personaId, text, title, isNewCase)
        }
        onSanitizeCustomer={async (text) => {
          const res = await api.sanitizeCustomerText(personaId, text);
          return res.sanitizedText;
        }}
      />
    </div>
  );
}

export default App;
