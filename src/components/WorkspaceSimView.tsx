import React, { useState } from 'react';
import { Calendar, MessageSquare, Video, Plus, CheckCircle2, Clock } from 'lucide-react';
import type { WorkspacePayload } from '../types';

interface WorkspaceSimViewProps {
  workspace: WorkspacePayload;
  onCreateCalendarEvent: (payload: {
    title: string;
    attendees: string[];
    startTime?: string;
    endTime?: string;
    caseId?: string | null;
  }) => Promise<{ autoResolvedAlerts: { alertId: string; methodLabel: string }[] }>;
  onApproveMeet: (alertId: string) => Promise<void>;
}

export const WorkspaceSimView: React.FC<WorkspaceSimViewProps> = ({
  workspace,
  onCreateCalendarEvent,
  onApproveMeet
}) => {
  const [title, setTitle] = useState('Walkthrough Call for CASE-9104');
  const [attendeeEmail, setAttendeeEmail] = useState('maya.lin@acmecloud.io');
  const [tsrEmail, setTsrEmail] = useState('arjun.mehta@meridiandesk.io');
  const [startTime, setStartTime] = useState('2026-12-06T13:15:00+05:30');
  const [endTime, setEndTime] = useState('2026-12-06T13:45:00+05:30');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setSyncMessage(null);
    try {
      const res = await onCreateCalendarEvent({
        title,
        attendees: [attendeeEmail.trim(), tsrEmail.trim()].filter(Boolean),
        startTime,
        endTime
      });
      if (res.autoResolvedAlerts.length > 0) {
        setSyncMessage(
          `Closed-Loop Reconciliation: Matched out-of-band Calendar event and auto-resolved ${res.autoResolvedAlerts
            .map((a) => a.alertId)
            .join(', ')}.`
        );
      } else {
        setSyncMessage('Google Calendar event created.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-gray-200 rounded-lg p-5">
        <h1 className="text-base font-semibold text-gray-900">
          Google Workspace Connectors &amp; Callback SLA Ledger
        </h1>
        <p className="text-xs text-gray-600 mt-0.5">
          Schedule meetings directly in Google Calendar to verify Stage 2 out-of-band closed-loop auto-resolution, inspect Google Chat alerts, and audit SLA policies.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Google Calendar + Out-of-Band Event Creator */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#1A73E8]" />
              Google Calendar — Create Manual Event (Out-of-Band Sync)
            </h2>

            <form onSubmit={handleManualCreate} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-gray-600 mb-1">Event Title</label>
                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-md"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gray-600 mb-1">Client Attendee Email</label>
                  <input
                    value={attendeeEmail}
                    onChange={(e) => setAttendeeEmail(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-md font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gray-600 mb-1">TSR Attendee Email</label>
                  <input
                    value={tsrEmail}
                    onChange={(e) => setTsrEmail(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-gray-300 rounded-md font-mono"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-gray-600 mb-1">Start</label>
                    <input
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="w-full px-2 py-1.5 text-[11px] bg-white border border-gray-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-gray-600 mb-1">End</label>
                    <input
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="w-full px-2 py-1.5 text-[11px] bg-white border border-gray-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              {syncMessage && (
                <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{syncMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-medium cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Google Calendar Event
              </button>
            </form>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
              Live Google Calendar ({workspace.calendarEvents.length})
            </h3>
            <div className="space-y-2">
              {workspace.calendarEvents.map((ev) => (
                <div key={ev.id} className="p-3 rounded-md bg-gray-50 border border-gray-200 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-gray-900">{ev.title}</div>
                    <div className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(ev.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                        {new Date(ev.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span>· {ev.attendees.join(', ')}</span>
                    </div>
                    <div className="text-[11px] text-[#1A73E8] font-mono mt-1 flex items-center gap-1">
                      <Video className="w-3 h-3" />
                      {ev.meetLink}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-white border border-gray-200 text-[10px] font-medium text-gray-600 shrink-0">
                    {ev.source}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Google Chat Feed */}
        <div className="lg:col-span-5 bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-emerald-700" />
            Google Chat Alert Stream ({workspace.chatMessages.length})
          </h2>
          <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
            {workspace.chatMessages.map((msg) => {
              const linkedAlert = workspace.callbackAlerts.find((a) => a.id === msg.alertId);
              return (
                <div
                  key={msg.id}
                  className={`p-3 rounded-md border text-xs space-y-1.5 ${
                    msg.type === 'manager_escalation'
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] text-gray-500">
                    <span className="font-semibold uppercase">{msg.channel}</span>
                    <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <div className="font-semibold text-gray-900">{msg.title}</div>
                  <p className="text-gray-700 leading-relaxed">{msg.body}</p>
                  {linkedAlert && linkedAlert.status === 'Awaiting Agent Approval' && (
                    <button
                      onClick={() => onApproveMeet(linkedAlert.id)}
                      className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1A73E8] hover:bg-[#1557B0] text-white text-[11px] font-medium cursor-pointer"
                    >
                      <Video className="w-3 h-3" />
                      Confirm &amp; Send Meet
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Callback & Governance Audit Ledger (Google Sheets equivalent) */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          Case &amp; Callback Ledger (Audit Trail)
        </h2>
        <div className="overflow-x-auto border border-gray-200 rounded-md">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold text-gray-600">
                <th className="py-2 px-3">Alert ID</th>
                <th className="py-2 px-3">Case</th>
                <th className="py-2 px-3">Direction</th>
                <th className="py-2 px-3">Severity</th>
                <th className="py-2 px-3">Status</th>
                <th className="py-2 px-3">Deadline Reasoning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {workspace.callbackAlerts.map((al) => (
                <tr key={al.id}>
                  <td className="py-2 px-3 font-mono font-semibold text-gray-900">{al.id}</td>
                  <td className="py-2 px-3 font-mono text-[#1A73E8]">{al.caseId}</td>
                  <td className="py-2 px-3 text-gray-700">{al.direction}</td>
                  <td className="py-2 px-3 font-semibold">{al.severity}</td>
                  <td className="py-2 px-3 font-medium text-gray-900">{al.status}</td>
                  <td className="py-2 px-3 text-gray-600">{al.deadlineReasoning}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
