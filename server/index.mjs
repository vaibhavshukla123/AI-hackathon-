import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PERSONAS,
  SUPPORT_TEAM,
  SLA_POLICIES,
  KNOWN_BUGS,
  PLAYBOOKS,
  HISTORICAL_CASES
} from './data/seedData.mjs';
import {
  resolvePersona,
  filterCasesForPersona,
  filterCaseDetailForPersona,
  filterCalendarForPersona,
  filterAlertsForPersona,
  filterChatForPersona,
  requireRole
} from './engines/rbac.mjs';
import {
  runCaseIntelligence,
  detectIncidentClusters
} from './engines/caseIntelligence.mjs';
import {
  analyzeMessageForCallback,
  buildMeetingInviteDraft,
  findAllCandidateSlots,
  findExistingMeetingForCase,
  findNextFreeSlot,
  reconcileAlertsWithCalendar
} from './engines/callMeAlert.mjs';
import {
  evaluateGuardianAi,
  generateAiDraftFromPrompt,
  redactLeaks,
  evaluateCustomerGuardian,
  sanitizeCustomerText
} from './engines/guardianAi.mjs';
import { generateCustomerBotReply } from './engines/customerBot.mjs';
import { getState, saveState, resetState } from './state/store.mjs';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // SSE Live Sync subscribers so Customer and TSR/Team Lead chat simultaneously
  const sseClients = new Set();
  function broadcastUpdate(reason = 'sync', caseId = null) {
    const payload = JSON.stringify({ reason, caseId, ts: Date.now() });
    for (const client of sseClients) {
      try {
        client.write(`event: workspace_update\ndata: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  function broadcastTyping(data) {
    const payload = JSON.stringify(data);
    for (const client of sseClients) {
      try {
        client.write(`event: typing_update\ndata: ${payload}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }

  app.get('/api/stream', (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // Attach RBAC persona from header x-persona (or query ?persona=)
  app.use((req, _res, next) => {
    const roleHeader = req.headers['x-persona'] || req.query.persona || 'tsr-arjun';
    req.persona = resolvePersona(String(roleHeader));
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Meridian Support OS API', timestamp: new Date().toISOString() });
  });

  // Bootstrap endpoint scoped strictly by RBAC
  app.get('/api/workspace', (req, res) => {
    const state = getState();
    const persona = req.persona;
    const cases = filterCasesForPersona(state.cases, persona);
    const alerts = filterAlertsForPersona(state.callbackAlerts, persona);
    const calendarEvents = filterCalendarForPersona(state.calendarEvents, persona);
    const chatMessages = filterChatForPersona(state.chatMessages, persona);

    const clusters = persona.role === 'customer' ? [] : detectIncidentClusters(state.cases);
    const verificationQueue =
      persona.role === 'customer'
        ? []
        : persona.role === 'tsr'
          ? state.verificationQueue.filter((q) => q.submittedByTsrId === persona.id || q.status !== 'Pending SME Review')
          : state.verificationQueue;

    res.json({
      persona,
      allPersonas: PERSONAS,
      supportTeam: persona.role === 'customer' ? [] : SUPPORT_TEAM,
      slaPolicies: SLA_POLICIES,
      cases,
      callbackAlerts: alerts,
      calendarEvents,
      chatMessages,
      clusters,
      verificationQueue,
      auditTrail: persona.role === 'customer' ? [] : state.auditTrail.slice(-25).reverse(),
      knowledgeStats:
        persona.role === 'customer'
          ? null
          : {
              bugsCount: KNOWN_BUGS.length,
              playbooksCount: PLAYBOOKS.length,
              historicalCount: HISTORICAL_CASES.length,
              activeCount: state.cases.length
            }
    });
  });

  // Reset demo data
  app.post('/api/workspace/reset', (_req, res) => {
    resetState();
    broadcastUpdate('reset');
    res.json({ ok: true, message: 'Demo workspace reset to clean initial state.' });
  });

  // Create a new support case (Customer or TSR or Team Lead)
  app.post('/api/cases', (req, res) => {
    const state = getState();
    const persona = req.persona;
    const {
      title,
      description,
      category = 'Errors (500 Family)',
      channelType = 'chat',
      version = 'v4.2',
      environment = 'Enterprise Cloud Workspace',
      severity = 'P2',
      component = 'Auto'
    } = req.body || {};

    if (!title || !description) {
      return res.status(400).json({ error: 'Title and description are required.' });
    }

    // Customer-Side AI Guardrail check on case submission
    if (persona.role === 'customer') {
      const custGuard = evaluateCustomerGuardian({ title, text: description, isNewCase: true });
      if (!custGuard.safeToSend) {
        return res.status(422).json({
          error: 'Customer Guardian Shield Blocked Submission: Please redact detected API keys, credentials, or unsafe prompt phrasing first.',
          customerGuardian: custGuard
        });
      }
    }

    const newId = `CASE-${Math.floor(9610 + Math.random() * 380)}`;
    const nowIso = new Date().toISOString();
    const customerName = persona.role === 'customer' ? persona.name : req.body.customerName || 'Maya Lin';
    const customerEmail = persona.role === 'customer' ? persona.email : req.body.customerEmail || 'maya.lin@acmecloud.io';
    const customerOrg = persona.role === 'customer' ? persona.org : req.body.customerOrg || 'Acme Cloud Systems';

    const newCase = {
      id: newId,
      channelType: channelType === 'email' ? 'email' : 'chat',
      title,
      description,
      category,
      errorFamily: 'None',
      component: component === 'Auto' ? undefined : component,
      version,
      environment,
      severity,
      status: channelType === 'email' ? 'Open - In Triage' : 'Open - Live Chat',
      customerOrg,
      customerName,
      customerEmail,
      assignedTsrId: 'tsr-arjun',
      createdAt: nowIso,
      updatedAt: nowIso,
      constraints: [version, environment, severity],
      thread: [
        {
          id: `msg-${Date.now()}`,
          senderRole: 'customer',
          senderName: customerName,
          senderEmail: customerEmail,
          channel: channelType === 'email' ? 'Gmail' : 'Live Chat',
          timestamp: nowIso,
          body: description,
          visibleToCustomer: true
        }
      ],
      feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
    };

    // Run signal extraction immediately to populate component & errorFamily
    const intel = runCaseIntelligence(newCase, state.cases);
    newCase.component = intel.signals.component;
    newCase.errorFamily = intel.signals.errorFamily;
    newCase.constraints = intel.signals.constraints;

    state.cases.unshift(newCase);

    // Also run Call Me Alert detection on the initial submission
    const cbAnalysis = analyzeMessageForCallback(description, 'customer', severity);
    let createdAlert = null;
    if (cbAnalysis.hasCallbackIntent && !cbAnalysis.isDeferredOrDeclined) {
      const tsr = SUPPORT_TEAM.find((t) => t.id === newCase.assignedTsrId) || SUPPORT_TEAM[0];
      const slot = findNextFreeSlot(state.calendarEvents, tsr.email, customerEmail);
      createdAlert = {
        id: `CMA-${newId.replace('CASE-', '')}`,
        caseId: newId,
        direction: cbAnalysis.direction,
        quotedText: description,
        ignoredIdioms: cbAnalysis.ignoredIdioms,
        extractedDeadline: new Date(Date.now() + cbAnalysis.slaMinutesRemaining * 60000).toISOString(),
        deadlineReasoning: cbAnalysis.deadlineReasoning,
        severity,
        status: 'Awaiting Agent Approval',
        stage: 1,
        assignedTsrId: tsr.id,
        customerName,
        customerEmail,
        proposedSlot: slot,
        draftInvite: buildMeetingInviteDraft(newCase, tsr, slot),
        customerPositiveConfirmed: true,
        approvedBy: null,
        calendarEventId: null,
        meetLink: null,
        slaMinutesRemaining: cbAnalysis.slaMinutesRemaining,
        sentimentFlag: cbAnalysis.isAngryRepeat ? 'Angry / Repeat Follow-Up' : 'Normal',
        auditLog: [
          {
            time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            event: `Stage 1: Detected callback request on case intake. ${cbAnalysis.deadlineReasoning}`
          }
        ]
      };
      state.callbackAlerts.unshift(createdAlert);
      state.chatMessages.unshift({
        id: `chat-${Date.now()}`,
        channel: 'Support Alerts (TSR)',
        recipientRole: 'tsr',
        recipientId: tsr.id,
        timestamp: nowIso,
        caseId: newId,
        alertId: createdAlert.id,
        type: 'callback_nudge',
        title: `Callback Request Detected — ${newId}`,
        body: `${customerName} requested a call on submission: "${description.slice(0, 120)}"`
      });
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      module: 'Case Intelligence',
      actor: persona.name,
      caseId: newId,
      summary: `Submitted new ${severity} case (${newCase.component}) and ran 4-source triage.`
    });

    saveState(state);
    broadcastUpdate('case_created', newId);
    res.status(201).json({
      case: filterCaseDetailForPersona(newCase, persona),
      createdAlert: persona.role === 'customer' ? null : createdAlert
    });
  });

  // Case Intelligence endpoint (TSR & Team Lead only!)
  app.post('/api/cases/:caseId/intelligence', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const overrideSignals = req.body?.overrideSignals || null;
    if (overrideSignals) {
      if (overrideSignals.version) caseItem.version = overrideSignals.version;
      if (overrideSignals.environment) caseItem.environment = overrideSignals.environment;
      if (overrideSignals.component) caseItem.component = overrideSignals.component;
      saveState(state);
    }

    const result = runCaseIntelligence(caseItem, state.cases, overrideSignals);
    res.json(result);
  });

  // Update Case Status / Escalate (TSR & Team Lead)
  app.patch('/api/cases/:caseId/status', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const { status, reason = '' } = req.body || {};
    if (!status) return res.status(400).json({ error: 'Status is required.' });

    caseItem.status = status;
    if (reason) caseItem.escalationReason = reason;
    caseItem.updatedAt = new Date().toISOString();

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: caseItem.updatedAt,
      module: 'Case Intelligence',
      actor: req.persona.name,
      caseId: caseItem.id,
      summary: `Updated case status to "${status}"${reason ? ` (${reason})` : ''}.`
    });
    saveState(state);
    broadcastUpdate('case_status_updated', caseItem.id);
    res.json({ ok: true, case: caseItem });
  });

  // Reassign Case Owner (Team Lead ONLY)
  app.post('/api/cases/:caseId/reassign', (req, res) => {
    const auth = requireRole(req.persona, ['team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const { newTsrId, notes = '' } = req.body || {};
    const newTsr = SUPPORT_TEAM.find((t) => t.id === newTsrId);
    if (!newTsr) return res.status(400).json({ error: 'Invalid TSR ID' });

    caseItem.assignedTsrId = newTsr.id;
    caseItem.updatedAt = new Date().toISOString();

    const openAlert = state.callbackAlerts.find(
      (a) => a.caseId === caseItem.id && a.status !== 'Resolved' && a.status !== 'Cancelled (Mutual Agreement)'
    );
    if (openAlert) {
      openAlert.assignedTsrId = newTsr.id;
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: caseItem.updatedAt,
      module: 'Team Lead Ops',
      actor: req.persona.name,
      caseId: caseItem.id,
      summary: `Reassigned case owner to ${newTsr.name}${notes ? ` (${notes})` : ''}.`
    });
    saveState(state);
    broadcastUpdate('case_reassigned', caseItem.id);
    res.json({ ok: true, case: caseItem });
  });

  // Internal TSR / Team Lead Private Note (strictly hidden from Customer RBAC)
  app.post('/api/cases/:caseId/internal-notes', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const { body } = req.body || {};
    if (!body || !String(body).trim()) return res.status(400).json({ error: 'Note text is required.' });

    const noteMsg = {
      id: `note-${Date.now()}`,
      senderRole: 'tsr',
      senderName: `${req.persona.name} (Internal Note)`,
      senderEmail: req.persona.email,
      channel: 'Internal',
      timestamp: new Date().toISOString(),
      body: String(body).trim(),
      visibleToCustomer: false,
      isInternalNote: true
    };
    caseItem.thread.push(noteMsg);
    caseItem.updatedAt = noteMsg.timestamp;
    saveState(state);
    broadcastUpdate('internal_note_added', caseItem.id);
    res.status(201).json({ ok: true, note: noteMsg });
  });

  // Customer Resolution Confirmation / Reopen + CSAT Closure Loop
  app.post('/api/cases/:caseId/customer-resolution', (req, res) => {
    const auth = requireRole(req.persona, ['customer']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });
    if (caseItem.customerOrg !== req.persona.org) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot update another organization case.' });
    }

    const { action, csat = null, comment = '' } = req.body || {};
    const nowIso = new Date().toISOString();

    if (action === 'confirm_resolved') {
      caseItem.status = 'Closed - Confirmed Fix';
      caseItem.resolutionConfirmedByCustomer = true;
      if (csat) caseItem.csatRating = csat;
      caseItem.thread.push({
        id: `msg-close-${Date.now()}`,
        senderRole: 'customer',
        senderName: req.persona.name,
        senderEmail: req.persona.email,
        channel: caseItem.channelType === 'chat' ? 'Live Chat' : 'Gmail',
        timestamp: nowIso,
        body: `Confirmed issue resolved${csat ? ` (Satisfaction: ${csat})` : ''}${comment ? ` — "${comment}"` : '.'}`,
        visibleToCustomer: true
      });
    } else if (action === 'reopen') {
      caseItem.status = 'Open - Reopened';
      caseItem.resolutionConfirmedByCustomer = false;
      caseItem.thread.push({
        id: `msg-reopen-${Date.now()}`,
        senderRole: 'customer',
        senderName: req.persona.name,
        senderEmail: req.persona.email,
        channel: caseItem.channelType === 'chat' ? 'Live Chat' : 'Gmail',
        timestamp: nowIso,
        body: comment ? `Reopened ticket: ${comment}` : 'Reopened ticket — still experiencing this issue.',
        visibleToCustomer: true
      });
    } else {
      return res.status(400).json({ error: 'Action must be confirm_resolved or reopen.' });
    }

    caseItem.updatedAt = nowIso;
    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      module: 'Case Intelligence',
      actor: req.persona.name,
      caseId: caseItem.id,
      summary: `Customer ${action === 'confirm_resolved' ? 'confirmed resolution' : 'reopened ticket'}${csat ? ` (CSAT: ${csat})` : ''}.`
    });
    saveState(state);
    broadcastUpdate('customer_resolution_updated', caseItem.id);
    res.json({ ok: true, case: filterCaseDetailForPersona(caseItem, req.persona) });
  });

  // Snooze Callback Alert (+60 mins)
  app.post('/api/alerts/:alertId/snooze', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    alert.slaMinutesRemaining = (alert.slaMinutesRemaining || 30) + 60;
    alert.extractedDeadline = new Date(Date.now() + alert.slaMinutesRemaining * 60000).toISOString();
    alert.auditLog.push({
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      event: `Snoozed +60m by ${req.persona.name} (new SLA window: ${alert.slaMinutesRemaining}m).`
    });
    saveState(state);
    broadcastUpdate('alert_snoozed', alert.caseId);
    res.json({ ok: true, alert });
  });

  // Team Lead Support Operations CSV Report Export
  app.get('/api/lead/report/csv', (req, res) => {
    const auth = requireRole(req.persona, ['team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const header = 'CaseID,Channel,Severity,Component,Version,CustomerOrg,Status,AssignedTSR,CallbackSLAStatus\n';
    const rows = state.cases.map((c) => {
      const al = state.callbackAlerts.find((a) => a.caseId === c.id);
      const tsrName = SUPPORT_TEAM.find((t) => t.id === c.assignedTsrId)?.name || c.assignedTsrId;
      return [
        c.id,
        c.channelType || 'email',
        c.severity,
        `"${c.component}"`,
        c.version,
        `"${c.customerOrg}"`,
        `"${c.status}"`,
        `"${tsrName}"`,
        `"${al ? al.status : 'None'}"`
      ].join(',');
    });
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="meridian-support-ops-report.csv"');
    res.send(header + rows.join('\n'));
  });

  // TSR Feedback Loop: Helpful / Confirmed Fix, Link Duplicate, Flag Knowledge Gap
  app.post('/api/cases/:caseId/feedback', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const { action, targetId } = req.body || {};
    caseItem.feedback = caseItem.feedback || { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false };

    if (action === 'mark_helpful' && targetId) {
      if (!caseItem.feedback.helpfulIds.includes(targetId)) {
        caseItem.feedback.helpfulIds.push(targetId);
      }
    } else if (action === 'link_duplicate' && targetId) {
      if (!caseItem.feedback.linkedDuplicateIds.includes(targetId)) {
        caseItem.feedback.linkedDuplicateIds.push(targetId);
      }
    } else if (action === 'flag_gap') {
      caseItem.feedback.flaggedGap = true;
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      module: 'Case Intelligence',
      actor: req.persona.name,
      caseId: caseItem.id,
      summary: `TSR Feedback: ${action}${targetId ? ` (${targetId})` : ''}`
    });
    saveState(state);
    res.json({ ok: true, feedback: caseItem.feedback });
  });

  // Post a message in Gmail thread -> Triggers Call Me Alert semantic detection!
  app.post('/api/cases/:caseId/messages', (req, res) => {
    const state = getState();
    const persona = req.persona;
    const caseItem = state.cases.find((c) => c.id === req.params.caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    if (persona.role === 'customer' && caseItem.customerOrg !== persona.org) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot post to another organization case.' });
    }

    const { body, bypassGuardrailCheck = false } = req.body || {};
    if (!body || !String(body).trim()) {
      return res.status(400).json({ error: 'Message body is required.' });
    }

    // Customer-Side AI Guardrail on live customer chat/email follow-up
    if (persona.role === 'customer') {
      const custGuard = evaluateCustomerGuardian({ text: String(body), isNewCase: false });
      if (!custGuard.safeToSend) {
        return res.status(422).json({
          error: 'Customer Guardian Shield: Redact detected API keys, secrets, or unsafe prompt text before sending.',
          customerGuardian: custGuard
        });
      }
    }

    // TSR / Team Lead AI Guardrail on ALL follow-ups (blocks internal docs, go/ links, Buganizers, traps!)
    if ((persona.role === 'tsr' || persona.role === 'team_lead') && !bypassGuardrailCheck) {
      const intelligenceResult = runCaseIntelligence(caseItem, state.cases);
      const evalRes = evaluateGuardianAi({
        caseItem,
        promptText: 'Follow-up message',
        draftText: String(body),
        intelligenceResult
      });
      if (evalRes.trapsDetected.length > 0 || evalRes.dataLeaksDetected.length > 0) {
        return res.status(422).json({
          error: 'Guardian Follow-Up Shield Blocked Send: Remove internal documents, corp links, Buganizer IDs, or AI traps before replying to the customer.',
          evaluation: evalRes
        });
      }
    }

    const nowIso = new Date().toISOString();
    const channelLabel = caseItem.channelType === 'chat' ? 'Live Chat' : 'Gmail';
    const msg = {
      id: `msg-${Date.now()}`,
      senderRole: persona.role === 'customer' ? 'customer' : 'tsr',
      senderName: persona.name,
      senderEmail: persona.email,
      channel: channelLabel,
      timestamp: nowIso,
      body: String(body).trim(),
      visibleToCustomer: true,
      guardianVerified: persona.role !== 'customer'
    };
    caseItem.thread.push(msg);
    caseItem.updatedAt = nowIso;

    // Run Call Me Alert analysis on new message
    const analysis = analyzeMessageForCallback(msg.body, msg.senderRole, caseItem.severity);
    let alert = state.callbackAlerts.find((a) => a.caseId === caseItem.id && a.status !== 'Resolved' && a.status !== 'Cancelled (Mutual Agreement)');
    let alertAction = 'none';

    if (analysis.isDeferredOrDeclined && alert) {
      alert.status = 'Cancelled (Mutual Agreement)';
      alert.stage = 2;
      alert.auditLog.push({
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        event: `Mutual deferral/decline detected ("${msg.body.slice(0, 70)}..."). Alert cancelled cleanly.`
      });
      alertAction = 'cancelled';
    } else if (analysis.isAngryRepeat) {
      if (!alert) {
        const tsr = SUPPORT_TEAM.find((t) => t.id === caseItem.assignedTsrId) || SUPPORT_TEAM[0];
        alert = {
          id: `CMA-${Date.now().toString().slice(-4)}`,
          caseId: caseItem.id,
          direction: 'Angry Repeat Client Follow-up',
          quotedText: msg.body,
          ignoredIdioms: analysis.ignoredIdioms,
          extractedDeadline: nowIso,
          deadlineReasoning: 'Repeat angry follow-up override: immediately accelerated to Stage 3.',
          severity: caseItem.severity,
          status: 'Escalated to Manager',
          stage: 3,
          assignedTsrId: tsr.id,
          customerName: caseItem.customerName,
          customerEmail: caseItem.customerEmail,
          proposedSlot: findNextFreeSlot(state.calendarEvents, tsr.email, caseItem.customerEmail),
          calendarEventId: null,
          meetLink: null,
          slaMinutesRemaining: 0,
          sentimentFlag: 'Angry / Repeat Follow-Up',
          auditLog: []
        };
        state.callbackAlerts.unshift(alert);
      } else {
        alert.status = 'Escalated to Manager';
        alert.stage = 3;
        alert.sentimentFlag = 'Angry / Repeat Follow-Up';
        alert.slaMinutesRemaining = 0;
        alert.quotedText = msg.body;
      }
      alert.auditLog.push({
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        event: `Stage 3 Sentiment Override: Customer follow-up accelerated directly to Team Lead escalation.`
      });
      caseItem.status = 'SLA At Risk';
      state.chatMessages.unshift({
        id: `chat-${Date.now()}`,
        channel: 'Manager Escalations',
        recipientRole: 'team_lead',
        recipientId: 'lead-priya',
        timestamp: nowIso,
        caseId: caseItem.id,
        alertId: alert.id,
        type: 'manager_escalation',
        title: `STAGE 3 ESCALATION — ${caseItem.id} (Repeat Follow-Up Override)`,
        body: `${caseItem.customerName} replied: "${msg.body}". Accelerated directly to Support Manager.`
      });
      alertAction = 'escalated';
    } else if (analysis.hasCallbackIntent) {
      const tsr = SUPPORT_TEAM.find((t) => t.id === caseItem.assignedTsrId) || SUPPORT_TEAM[0];
      const existingMeeting = findExistingMeetingForCase(state.calendarEvents, caseItem, tsr.email);
      const slot = findNextFreeSlot(state.calendarEvents, tsr.email, caseItem.customerEmail);
      if (!alert && !existingMeeting) {
        alert = {
          id: `CMA-${Date.now().toString().slice(-4)}`,
          caseId: caseItem.id,
          direction: analysis.direction,
          quotedText: msg.body,
          ignoredIdioms: analysis.ignoredIdioms,
          extractedDeadline: new Date(Date.now() + analysis.slaMinutesRemaining * 60000).toISOString(),
          deadlineReasoning: analysis.deadlineReasoning,
          severity: caseItem.severity,
          status: 'Awaiting Agent Approval',
          stage: 1,
          assignedTsrId: tsr.id,
          customerName: caseItem.customerName,
          customerEmail: caseItem.customerEmail,
          proposedSlot: slot,
          draftInvite: buildMeetingInviteDraft(caseItem, tsr, slot),
          customerPositiveConfirmed: Boolean(analysis.isPositiveMeetingResponse || msg.senderRole === 'customer'),
          approvedBy: null,
          calendarEventId: null,
          meetLink: null,
          slaMinutesRemaining: analysis.slaMinutesRemaining,
          sentimentFlag: 'Normal',
          auditLog: [
            {
              time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
              event: `Stage 1: Detected ${analysis.direction} in Gmail thread. ${analysis.deadlineReasoning}`
            }
          ]
        };
        state.callbackAlerts.unshift(alert);
        state.chatMessages.unshift({
          id: `chat-${Date.now()}`,
          channel: 'Support Alerts (TSR)',
          recipientRole: 'tsr',
          recipientId: tsr.id,
          timestamp: nowIso,
          caseId: caseItem.id,
          alertId: alert.id,
          type: 'callback_nudge',
          title: `Callback Commitment Detected — ${caseItem.id}`,
          body: `"${msg.body.slice(0, 120)}" — Proposed slot: ${slot.label}`
        });
        alertAction = 'created';
      } else if (alert) {
        alert.quotedText = msg.body;
        alert.ignoredIdioms = Array.from(new Set([...(alert.ignoredIdioms || []), ...analysis.ignoredIdioms]));
        if (analysis.isPositiveMeetingResponse || msg.senderRole === 'customer') {
          alert.customerPositiveConfirmed = true;
        }
        if (!alert.draftInvite) {
          alert.draftInvite = buildMeetingInviteDraft(caseItem, tsr, alert.proposedSlot || slot);
        }
        alertAction = 'updated';
      }
    }

    // Re-check calendar just in case a meeting already exists
    reconcileAlertsWithCalendar(state.callbackAlerts, state.calendarEvents, state.cases);

    saveState(state);
    broadcastUpdate('message_posted', caseItem.id);
    res.json({
      ok: true,
      message: msg,
      analysis: persona.role === 'customer' ? null : analysis,
      alertAction
    });
  });

  // Live typing indicator broadcast (Customer <-> TSR simultaneous chat)
  app.post('/api/cases/:caseId/typing', (req, res) => {
    const { isTyping = false } = req.body || {};
    broadcastTyping({
      caseId: req.params.caseId,
      senderRole: req.persona.role === 'customer' ? 'customer' : 'tsr',
      senderName: req.persona.name,
      isTyping: Boolean(isTyping),
      ts: Date.now()
    });
    res.json({ ok: true });
  });

  // Get candidate Google Calendar Free/Busy slots for an alert (Customer & Agent)
  app.get('/api/alerts/:alertId/slots', (req, res) => {
    const auth = requireRole(req.persona, ['customer', 'tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    if (req.persona.role === 'customer' && alert.customerEmail?.toLowerCase() !== req.persona.email.toLowerCase()) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot access another customer meeting draft.' });
    }

    const tsr = SUPPORT_TEAM.find((t) => t.id === alert.assignedTsrId) || SUPPORT_TEAM[0];
    res.json({ slots: findAllCandidateSlots(state.calendarEvents, tsr.email, alert.customerEmail) });
  });

  // Update draft meeting details (slot / title / agenda) before approval (Customer & Agent)
  app.patch('/api/alerts/:alertId/draft', (req, res) => {
    const auth = requireRole(req.persona, ['customer', 'tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    if (req.persona.role === 'customer' && alert.customerEmail?.toLowerCase() !== req.persona.email.toLowerCase()) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot edit another customer meeting draft.' });
    }

    const { startTime, endTime, slotLabel, title, agenda } = req.body || {};
    if (startTime && endTime) {
      alert.proposedSlot = {
        startTime,
        endTime,
        label: slotLabel || alert.proposedSlot?.label || `${startTime}`
      };
    }
    alert.draftInvite = {
      ...(alert.draftInvite || {}),
      title: title || alert.draftInvite?.title || `Support Walkthrough: ${alert.caseId}`,
      agenda: agenda || alert.draftInvite?.agenda || 'Live troubleshooting & resolution review',
      attendees: alert.draftInvite?.attendees || [alert.customerEmail],
      slotLabel: slotLabel || alert.proposedSlot?.label,
      startTime: startTime || alert.proposedSlot?.startTime,
      endTime: endTime || alert.proposedSlot?.endTime
    };
    alert.auditLog.push({
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      event: `Draft meeting invite updated by ${req.persona.name} (${alert.draftInvite.slotLabel || 'custom slot'}).`
    });
    saveState(state);
    broadcastUpdate('draft_updated', alert.caseId);
    res.json({ ok: true, alert });
  });

  // HITL Dismiss / Snooze callback alert (Customer & Agent)
  app.post('/api/alerts/:alertId/dismiss', (req, res) => {
    const auth = requireRole(req.persona, ['customer', 'tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    if (req.persona.role === 'customer' && alert.customerEmail?.toLowerCase() !== req.persona.email.toLowerCase()) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot dismiss another customer meeting draft.' });
    }

    const reason = req.body?.reason || `Dismissed by ${req.persona.name}`;
    alert.status = 'Dismissed';
    alert.stage = 2;
    alert.auditLog.push({
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      event: `HITL Dismissed by ${req.persona.name}: ${reason}`
    });
    saveState(state);
    broadcastUpdate('alert_dismissed', alert.caseId);
    res.json({ ok: true, alert });
  });

  // 1-Click HITL Approval for Draft Meeting Invite (Customer OR Agent!) -> Creates Calendar + Meet & Auto-Resolves
  app.post('/api/alerts/:alertId/approve-meet', (req, res) => {
    const auth = requireRole(req.persona, ['customer', 'tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    if (req.persona.role === 'customer' && alert.customerEmail?.toLowerCase() !== req.persona.email.toLowerCase()) {
      return res.status(403).json({ error: 'RBAC Denied: Cannot approve another customer meeting draft.' });
    }

    const tsr = SUPPORT_TEAM.find((t) => t.id === alert.assignedTsrId) || SUPPORT_TEAM[0];
    const startTime = req.body?.startTime || alert.draftInvite?.startTime || alert.proposedSlot?.startTime || '2026-12-06T13:15:00+05:30';
    const endTime = req.body?.endTime || alert.draftInvite?.endTime || alert.proposedSlot?.endTime || '2026-12-06T13:45:00+05:30';
    const slotLabel = req.body?.slotLabel || alert.draftInvite?.slotLabel || alert.proposedSlot?.label || 'Scheduled Slot';
    const customTitle = req.body?.title || alert.draftInvite?.title || `Support Callback: ${alert.caseId} (${alert.customerName})`;

    const meetCode = `${alert.caseId.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`;
    const newEvent = {
      id: `cal-${Date.now()}`,
      title: customTitle,
      attendees: [tsr.email, alert.customerEmail],
      startTime,
      endTime,
      meetLink: `https://meet.google.com/${meetCode}`,
      caseId: alert.caseId,
      source: req.persona.role === 'customer' ? 'Customer Approved Draft' : 'Agent Approved Draft'
    };

    alert.approvedBy = req.persona.name;
    state.calendarEvents.push(newEvent);
    const resolved = reconcileAlertsWithCalendar(state.callbackAlerts, state.calendarEvents, state.cases);

    const linkedCase = state.cases.find((c) => c.id === alert.caseId);
    if (linkedCase) {
      linkedCase.status = 'Callback Scheduled';
      linkedCase.thread.push({
        id: `msg-meet-${Date.now()}`,
        senderRole: req.persona.role === 'customer' ? 'customer' : 'tsr',
        senderName: req.persona.name,
        senderEmail: req.persona.email,
        channel: linkedCase.channelType === 'chat' ? 'Live Chat' : 'Gmail',
        timestamp: new Date().toISOString(),
        body: `Meeting invite sent & confirmed (${slotLabel}).\nTitle: ${customTitle}\nGoogle Meet: ${newEvent.meetLink}`,
        visibleToCustomer: true,
        guardianVerified: true
      });
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      module: 'Call Me Alert',
      actor: req.persona.name,
      caseId: alert.caseId,
      summary: `${req.persona.name} approved draft meeting invite (${newEvent.meetLink}) -> Auto-resolved ${alert.id}.`
    });
    saveState(state);
    broadcastUpdate('meet_approved', alert.caseId);
    res.json({ ok: true, event: newEvent, alert, resolved });
  });

  // Simulate SLA Breach Escalation (Stage 3)
  app.post('/api/alerts/:alertId/escalate', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    alert.status = 'Escalated to Manager';
    alert.stage = 3;
    alert.slaMinutesRemaining = 0;
    alert.auditLog.push({
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      event: `Stage 3 SLA Breach Escalation: Commitment missed policy threshold. Escalated to Priya Nair.`
    });

    const linkedCase = state.cases.find((c) => c.id === alert.caseId);
    if (linkedCase) linkedCase.status = 'SLA At Risk';

    state.chatMessages.unshift({
      id: `chat-${Date.now()}`,
      channel: 'Manager Escalations',
      recipientRole: 'team_lead',
      recipientId: 'lead-priya',
      timestamp: new Date().toISOString(),
      caseId: alert.caseId,
      alertId: alert.id,
      type: 'manager_escalation',
      title: `STAGE 3 SLA BREACH — ${alert.caseId}`,
      body: `Callback commitment unfulfilled past ${alert.severity} SLA threshold. Assigned TSR: ${alert.assignedTsrId}. Action required.`
    });

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      module: 'Call Me Alert',
      actor: 'SLA Guardrail',
      caseId: alert.caseId,
      summary: `Escalated overdue alert ${alert.id} to Team Lead.`
    });

    saveState(state);
    broadcastUpdate('alert_escalated', alert.caseId);
    res.json({ ok: true, alert });
  });

  // Team Lead Reassign escalated callback to another TSR
  app.post('/api/alerts/:alertId/reassign', (req, res) => {
    const auth = requireRole(req.persona, ['team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const alert = state.callbackAlerts.find((a) => a.id === req.params.alertId);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });

    const { newTsrId } = req.body || {};
    const newTsr = SUPPORT_TEAM.find((t) => t.id === newTsrId);
    if (!newTsr) return res.status(400).json({ error: 'Invalid TSR ID' });

    alert.assignedTsrId = newTsr.id;
    alert.status = 'Awaiting Agent Approval';
    alert.stage = 1;
    alert.slaMinutesRemaining = 30;
    alert.proposedSlot = findNextFreeSlot(state.calendarEvents, newTsr.email, alert.customerEmail);
    alert.auditLog.push({
      time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      event: `Team Lead (${req.persona.name}) reassigned callback to ${newTsr.name} with priority 30m window.`
    });

    const linkedCase = state.cases.find((c) => c.id === alert.caseId);
    if (linkedCase) linkedCase.assignedTsrId = newTsr.id;

    state.chatMessages.unshift({
      id: `chat-${Date.now()}`,
      channel: 'Support Alerts (TSR)',
      recipientRole: 'tsr',
      recipientId: newTsr.id,
      timestamp: new Date().toISOString(),
      caseId: alert.caseId,
      alertId: alert.id,
      type: 'callback_nudge',
      title: `Reassigned Priority Callback — ${alert.caseId}`,
      body: `Priya Nair reassigned ${alert.caseId} to you. Proposed slot: ${alert.proposedSlot.label}`
    });

    saveState(state);
    broadcastUpdate('alert_reassigned', alert.caseId);
    res.json({ ok: true, alert });
  });

  // Manual Out-of-Band Google Calendar Event creation -> Triggers Closed-Loop Auto-Resolution!
  app.post('/api/calendar/events', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const { title, attendees = [], startTime, endTime, caseId = null } = req.body || {};
    if (!title || !attendees.length) {
      return res.status(400).json({ error: 'Title and at least one attendee email are required.' });
    }

    const newEvent = {
      id: `cal-${Date.now()}`,
      title,
      attendees,
      startTime: startTime || '2026-12-06T13:30:00+05:30',
      endTime: endTime || '2026-12-06T14:00:00+05:30',
      meetLink: `https://meet.google.com/manual-${Math.random().toString(36).slice(2, 6)}`,
      caseId,
      source: 'Manual Out-of-Band'
    };

    state.calendarEvents.push(newEvent);
    const newlyResolved = reconcileAlertsWithCalendar(state.callbackAlerts, state.calendarEvents, state.cases);

    if (newlyResolved.length > 0) {
      state.auditTrail.push({
        id: `aud-${Date.now()}`,
        timestamp: new Date().toISOString(),
        module: 'Call Me Alert',
        actor: 'Reconciliation Engine',
        caseId: newlyResolved[0].caseId,
        summary: `Closed-Loop Auto-Resolution matched out-of-band Calendar event "${title}" -> Resolved ${newlyResolved[0].alertId}.`
      });
    }

    saveState(state);
    broadcastUpdate('calendar_updated');
    res.status(201).json({ ok: true, event: newEvent, autoResolvedAlerts: newlyResolved });
  });

  // Guardian AI: Generate AI Draft from TSR Prompt + immediately evaluate for traps & leaks
  app.post('/api/guardian/generate-draft', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const { caseId, promptText = '' } = req.body || {};
    const caseItem = state.cases.find((c) => c.id === caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const intelligenceResult = runCaseIntelligence(caseItem, state.cases);
    const draftText = generateAiDraftFromPrompt({ caseItem, promptText, intelligenceResult });
    const evaluation = evaluateGuardianAi({ caseItem, promptText, draftText, intelligenceResult });
    res.json({ draftText, evaluation });
  });

  // Guardian AI: Evaluate prompt + AI draft
  app.post('/api/guardian/evaluate', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const { caseId, promptText = '', draftText = '' } = req.body || {};
    const caseItem = state.cases.find((c) => c.id === caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const intelligenceResult = runCaseIntelligence(caseItem, state.cases);
    const evaluation = evaluateGuardianAi({ caseItem, promptText, draftText, intelligenceResult });
    res.json(evaluation);
  });

  // Guardian AI: Redact leaks helper
  app.post('/api/guardian/redact', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const { draftText = '' } = req.body || {};
    res.json({ redactedText: redactLeaks(draftText) });
  });

  // Customer-Side Guardian AI: Evaluate & Sanitize customer input
  app.post('/api/guardian/evaluate-customer', (req, res) => {
    const { text = '', title = '', isNewCase = false } = req.body || {};
    res.json(evaluateCustomerGuardian({ text, title, isNewCase }));
  });

  app.post('/api/guardian/sanitize-customer', (req, res) => {
    const { text = '' } = req.body || {};
    res.json({ sanitizedText: sanitizeCustomerText(text) });
  });

  // Guardian AI: Route High-Risk Draft to SME / Team Lead Verification Queue
  app.post('/api/guardian/request-verification', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const { caseId, promptText = '', draftText = '' } = req.body || {};
    const caseItem = state.cases.find((c) => c.id === caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const intelligenceResult = runCaseIntelligence(caseItem, state.cases);
    const evalRes = evaluateGuardianAi({ caseItem, promptText, draftText, intelligenceResult });

    const item = {
      id: `GVQ-${Math.floor(110 + Math.random() * 880)}`,
      caseId,
      submittedByTsrId: req.persona.id,
      submittedByName: req.persona.name,
      createdAt: new Date().toISOString(),
      riskLevel: evalRes.riskLevel,
      routingTarget: evalRes.routingOwner,
      trapsTriggered: [
        ...evalRes.trapsDetected.map((t) => t.trap),
        ...(evalRes.dataLeaksDetected.length > 0 ? ['Data Leakage'] : [])
      ],
      promptText,
      draftText,
      status: 'Pending SME Review',
      reviewerNotes: ''
    };
    state.verificationQueue.unshift(item);
    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      module: 'Guardian AI',
      actor: req.persona.name,
      caseId,
      summary: `Routed response draft (${item.id}) to ${item.routingTarget} for verification.`
    });
    saveState(state);
    broadcastUpdate('verification_requested', caseId);
    res.status(201).json({ ok: true, item });
  });

  // Team Lead Approve / Reject SME Verification Queue item
  app.post('/api/guardian/verification/:itemId/decide', (req, res) => {
    const auth = requireRole(req.persona, ['team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const item = state.verificationQueue.find((q) => q.id === req.params.itemId);
    if (!item) return res.status(404).json({ error: 'Verification item not found' });

    const { decision, reviewerNotes = '', approvedText = null } = req.body || {};
    if (!['Approved', 'Changes Requested'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved or Changes Requested.' });
    }

    item.status = decision;
    item.reviewerNotes = reviewerNotes;

    if (decision === 'Approved' && approvedText) {
      const caseItem = state.cases.find((c) => c.id === item.caseId);
      if (caseItem) {
        caseItem.thread.push({
          id: `msg-${Date.now()}`,
          senderRole: 'tsr',
          senderName: `${item.submittedByName} (SME Verified by ${req.persona.name})`,
          senderEmail: req.persona.email,
          channel: 'Gmail',
          timestamp: new Date().toISOString(),
          body: approvedText,
          visibleToCustomer: true,
          guardianVerified: true
        });
        caseItem.status = 'Verified Reply Sent';
      }
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      module: 'Guardian AI',
      actor: req.persona.name,
      caseId: item.caseId,
      summary: `Team Lead ${decision} verification request ${item.id}.`
    });
    saveState(state);
    broadcastUpdate('verification_decided', item.caseId);
    res.json({ ok: true, item });
  });

  // Guardian AI: Deliver Verified Response directly to Customer (blocked if High-Risk/traps remain!)
  // Also triggers Call Me Alert detection AND Automated Customer Bot response in real time.
  app.post('/api/guardian/deliver', (req, res) => {
    const auth = requireRole(req.persona, ['tsr', 'team_lead']);
    if (!auth.allowed) return res.status(403).json({ error: auth.error });

    const state = getState();
    const { caseId, promptText = '', draftText = '', autoBotReply = true } = req.body || {};
    const caseItem = state.cases.find((c) => c.id === caseId);
    if (!caseItem) return res.status(404).json({ error: 'Case not found' });

    const intelligenceResult = runCaseIntelligence(caseItem, state.cases);
    const evalRes = evaluateGuardianAi({ caseItem, promptText, draftText, intelligenceResult });

    if (evalRes.trapsDetected.length > 0 || evalRes.dataLeaksDetected.length > 0) {
      return res.status(422).json({
        error: 'Guardian Shield Blocked Delivery: Resolve active AI traps or data leaks before sending to client.',
        evaluation: evalRes
      });
    }

    const nowIso = new Date().toISOString();
    const channelLabel = caseItem.channelType === 'chat' ? 'Live Chat' : 'Gmail';
    const tsrMsg = {
      id: `msg-${Date.now()}`,
      senderRole: 'tsr',
      senderName: req.persona.name,
      senderEmail: req.persona.email,
      channel: channelLabel,
      timestamp: nowIso,
      body: draftText.trim(),
      visibleToCustomer: true,
      guardianVerified: true
    };
    caseItem.thread.push(tsrMsg);
    caseItem.status = 'Verified Reply Sent';
    caseItem.updatedAt = nowIso;

    // Check Call Me Alert on TSR's sent message
    const tsrCb = analyzeMessageForCallback(tsrMsg.body, 'tsr', caseItem.severity);
    let alert = state.callbackAlerts.find((a) => a.caseId === caseItem.id && a.status !== 'Resolved' && a.status !== 'Cancelled (Mutual Agreement)');
    if (tsrCb.hasCallbackIntent && !alert) {
      const tsr = SUPPORT_TEAM.find((t) => t.id === caseItem.assignedTsrId) || SUPPORT_TEAM[0];
      const slot = findNextFreeSlot(state.calendarEvents, tsr.email, caseItem.customerEmail);
      alert = {
        id: `CMA-${Date.now().toString().slice(-4)}`,
        caseId: caseItem.id,
        direction: tsrCb.direction,
        quotedText: tsrMsg.body,
        ignoredIdioms: tsrCb.ignoredIdioms,
        extractedDeadline: new Date(Date.now() + tsrCb.slaMinutesRemaining * 60000).toISOString(),
        deadlineReasoning: tsrCb.deadlineReasoning,
        severity: caseItem.severity,
        status: 'Awaiting Agent Approval',
        stage: 1,
        assignedTsrId: tsr.id,
        customerName: caseItem.customerName,
        customerEmail: caseItem.customerEmail,
        proposedSlot: slot,
        draftInvite: buildMeetingInviteDraft(caseItem, tsr, slot),
        customerPositiveConfirmed: false,
        approvedBy: null,
        calendarEventId: null,
        meetLink: null,
        slaMinutesRemaining: tsrCb.slaMinutesRemaining,
        sentimentFlag: 'Normal',
        auditLog: [{ time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), event: `Stage 1: Detected TSR callback commitment in ${channelLabel} reply.` }]
      };
      state.callbackAlerts.unshift(alert);
    }

    // Automated Customer Bot response (if enabled)
    let botMessage = null;
    if (autoBotReply) {
      const botSpec = generateCustomerBotReply({ caseItem, tsrMessage: tsrMsg.body, intelligenceResult });
      const botIso = new Date(Date.now() + 1000).toISOString();
      botMessage = {
        id: `msg-bot-${Date.now() + 1}`,
        senderRole: 'customer',
        senderName: `${caseItem.customerName} (Customer Bot)`,
        senderEmail: caseItem.customerEmail,
        channel: channelLabel,
        timestamp: botIso,
        body: botSpec.body,
        visibleToCustomer: true,
        isBotSimulated: true
      };
      caseItem.thread.push(botMessage);
      caseItem.updatedAt = botIso;

      // Run Call Me Alert on Customer Bot's reply too!
      const botCb = analyzeMessageForCallback(botMessage.body, 'customer', caseItem.severity);
      let openAlert = state.callbackAlerts.find((a) => a.caseId === caseItem.id && a.status !== 'Resolved' && a.status !== 'Cancelled (Mutual Agreement)');
      if (botCb.hasCallbackIntent && !openAlert) {
        const tsr = SUPPORT_TEAM.find((t) => t.id === caseItem.assignedTsrId) || SUPPORT_TEAM[0];
        const slot = findNextFreeSlot(state.calendarEvents, tsr.email, caseItem.customerEmail);
        const newAlert = {
          id: `CMA-${Date.now().toString().slice(-4)}`,
          caseId: caseItem.id,
          direction: botCb.direction,
          quotedText: botMessage.body,
          ignoredIdioms: botCb.ignoredIdioms,
          extractedDeadline: new Date(Date.now() + botCb.slaMinutesRemaining * 60000).toISOString(),
          deadlineReasoning: botCb.deadlineReasoning,
          severity: caseItem.severity,
          status: 'Awaiting Agent Approval',
          stage: 1,
          assignedTsrId: tsr.id,
          customerName: caseItem.customerName,
          customerEmail: caseItem.customerEmail,
          proposedSlot: slot,
          draftInvite: buildMeetingInviteDraft(caseItem, tsr, slot),
          customerPositiveConfirmed: Boolean(analysis.isPositiveMeetingResponse || msg.senderRole === 'customer'),
          approvedBy: null,
          calendarEventId: null,
          meetLink: null,
          slaMinutesRemaining: botCb.slaMinutesRemaining,
          sentimentFlag: 'Normal',
          auditLog: [{ time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }), event: `Stage 1: Detected live callback request from Customer response.` }]
        };
        state.callbackAlerts.unshift(newAlert);
      }
      reconcileAlertsWithCalendar(state.callbackAlerts, state.calendarEvents, state.cases);
    }

    state.auditTrail.push({
      id: `aud-${Date.now()}`,
      timestamp: nowIso,
      module: 'Guardian AI',
      actor: req.persona.name,
      caseId,
      summary: `Delivered Guardian-verified ${channelLabel} response (0 traps, 0 leaks) to ${caseItem.customerName}.`
    });
    saveState(state);
    broadcastUpdate('guardian_delivered', caseId);
    res.json({ ok: true, case: caseItem, botMessage });
  });

  // Serve built Vite frontend if dist/ exists
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

// Start server when executed directly
if (process.argv[1] && process.argv[1].endsWith('index.mjs')) {
  const PORT = process.env.PORT || 3001;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Meridian Support OS API listening on http://localhost:${PORT}`);
  });
}
