import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, Eraser } from 'lucide-react';
import type { CustomerGuardianEvaluation, UserRole } from '../types';

interface NewCaseModalProps {
  open: boolean;
  role: UserRole;
  onClose: () => void;
  onCreate: (payload: Record<string, string>) => Promise<void>;
  onEvaluateCustomer: (text: string, title?: string, isNewCase?: boolean) => Promise<CustomerGuardianEvaluation>;
  onSanitizeCustomer: (text: string) => Promise<string>;
}

const DEMO_TEMPLATES = [
  {
    label: 'NotebookLM Drive Unavailable',
    title: 'NotebookLM Google Drive sources greyed out for our org',
    description: 'Inside NotebookLM, Google Drive is not available / greyed out for all users. Can someone jump on a quick Google Meet today to check our Workspace scopes?',
    category: 'NotebookLM',
    channelType: 'chat',
    version: 'v4.2',
    environment: 'Google Workspace + NotebookLM',
    severity: 'P2'
  },
  {
    label: '24-Hr Refund Orchestration Error',
    title: '24 hr cancellation refund failed with Payment Orchestration Error',
    description: 'We cancelled within 24 hours (Yes), and the billing portal returned a Payment Orchestration Error. Please give me a call soon.',
    category: 'Billing Queries',
    channelType: 'chat',
    version: 'v4.2',
    environment: 'Billing Portal',
    severity: 'P2'
  },
  {
    label: '403 Billing Disabled',
    title: '403 Permission Denied, Billing Disabled across Workspace APIs',
    description: 'All Workspace AI calls fail with 403 permission denied, billing disabled even though our firewall has not changed.',
    category: 'Errors (400 Family)',
    channelType: 'chat',
    version: 'v4.2',
    environment: 'Google Cloud Workspace',
    severity: 'P1'
  },
  {
    label: 'Model Armor Policy Block',
    title: 'Model Armor Security Policy Violation on JSON tool schema',
    description: 'Model Armor raises Security Policy Violation when passing structured JSON schemas from our agent.',
    category: 'Model Armor',
    channelType: 'email',
    version: 'v4.2',
    environment: 'Gemini Enterprise',
    severity: 'P2'
  }
];

export const NewCaseModal: React.FC<NewCaseModalProps> = ({
  open,
  role,
  onClose,
  onCreate,
  onEvaluateCustomer,
  onSanitizeCustomer
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Errors (500 Family)');
  const [channelType, setChannelType] = useState<'chat' | 'email'>('chat');
  const [version, setVersion] = useState('v4.2');
  const [environment, setEnvironment] = useState('Enterprise Cloud Workspace');
  const [severity, setSeverity] = useState('P2');
  const [submitting, setSubmitting] = useState(false);
  const [guard, setGuard] = useState<CustomerGuardianEvaluation | null>(null);

  useEffect(() => {
    if (!open || role !== 'customer') {
      setGuard(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const res = await onEvaluateCustomer(description, title, true);
        if (!cancelled) setGuard(res);
      } catch {
        // ignore
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [open, role, title, description]);

  if (!open) return null;

  const applyTemplate = (tpl: (typeof DEMO_TEMPLATES)[number]) => {
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCategory(tpl.category);
    setChannelType(tpl.channelType as 'chat' | 'email');
    setVersion(tpl.version);
    setEnvironment(tpl.environment);
    setSeverity(tpl.severity);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      await onCreate({ title, description, category, channelType, version, environment, severity });
      setTitle('');
      setDescription('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl shadow-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Submit New Support Case</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <div className="text-[11px] font-medium text-slate-500 mb-1.5">Quick Fill Demo Scenario:</div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-medium cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Case Title</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Describe the issue briefly..."
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Problem Statement (Plain Language — optionally include a callback request!)
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what happened, error codes, recent upgrades, and whether you need a quick Google Meet call..."
              className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          {guard && !guard.safeToSend && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-rose-700" />
                Customer Guardian Shield: {guard.risks[0]?.title}
              </div>
              <p>{guard.risks[0]?.detail}</p>
              <button
                type="button"
                onClick={async () => {
                  const cleaned = await onSanitizeCustomer(description);
                  setDescription(cleaned);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-700 text-white text-[11px] font-medium cursor-pointer"
              >
                <Eraser className="w-3 h-3" />
                Redact Secrets
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Channel</label>
              <select
                value={channelType}
                onChange={(e) => setChannelType(e.target.value as 'chat' | 'email')}
                className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="chat">Live Chat</option>
                <option value="email">Email (Gmail)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option>Errors (300 Family)</option>
                <option>Errors (400 Family)</option>
                <option>Errors (500 Family)</option>
                <option>Feature Requests</option>
                <option>Billing Queries</option>
                <option>Model Armor</option>
                <option>MCP / Skills / Agents</option>
                <option>NotebookLM</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="P1">P1 (Critical)</option>
                <option value="P2">P2 (High)</option>
                <option value="P3">P3 (Normal)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Version</label>
              <input
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Environment</label>
              <input
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || (guard ? !guard.safeToSend : false)}
              className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium cursor-pointer disabled:bg-slate-200 disabled:text-slate-500"
            >
              {submitting ? 'Submitting...' : 'Submit & Run Triage'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
