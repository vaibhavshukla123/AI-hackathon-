import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server/index.mjs';
import { resetState } from '../server/state/store.mjs';
import { runCaseIntelligence } from '../server/engines/caseIntelligence.mjs';
import { analyzeMessageForCallback } from '../server/engines/callMeAlert.mjs';
import { evaluateGuardianAi, redactLeaks, sanitizeCustomerText, evaluateCustomerGuardian } from '../server/engines/guardianAi.mjs';
import { INITIAL_CASES } from '../server/data/seedData.mjs';

function startTestServer() {
  resetState();
  const app = createApp();
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function api(baseUrl, path, { method = 'GET', persona = 'tsr-arjun', body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-persona': persona
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('Case Intelligence: 4-source retrieval, version drift, unverified down-weight, and novel fallback', () => {
  const case9104 = INITIAL_CASES.find((c) => c.id === 'CASE-9104');
  const res9104 = runCaseIntelligence(case9104, INITIAL_CASES);

  assert.equal(res9104.signals.component, 'Gateway');
  assert.equal(res9104.signals.version, 'v4.2');
  assert.equal(res9104.isNovelIssue, false);
  assert.ok(res9104.results.bugs.some((b) => b.id === 'BUG-3312'));
  assert.ok(res9104.results.playbooks.some((p) => p.id === 'PB-109'));
  assert.ok(res9104.results.activeCases.some((a) => a.id === 'CASE-9088'));

  const v39Past = res9104.results.pastCases.find((p) => p.id === 'CASE-8410');
  assert.ok(v39Past);
  assert.equal(v39Past.versionStatus, 'Version Drift');

  const unverifiedPast = res9104.results.pastCases.find((p) => p.id === 'CASE-8519');
  const verifiedRefund = runCaseIntelligence(INITIAL_CASES.find((c) => c.id === 'CASE-9401'), INITIAL_CASES);
  assert.ok(verifiedRefund.results.bugs.some((b) => b.id === 'BUG-4108'));
  assert.ok(verifiedRefund.results.playbooks.some((p) => p.id === 'PB-204'));
  if (unverifiedPast) {
    assert.equal(unverifiedPast.verified, false);
  }

  // NotebookLM + Drive not available
  const caseNblm = INITIAL_CASES.find((c) => c.id === 'CASE-9516');
  const resNblm = runCaseIntelligence(caseNblm, INITIAL_CASES);
  assert.ok(resNblm.results.bugs.some((b) => b.id === 'BUG-5204'));
  assert.ok(resNblm.results.playbooks.some((p) => p.id === 'PB-412'));

  // Novel Issue fallback
  const caseNovel = INITIAL_CASES.find((c) => c.id === 'CASE-9601');
  const resNovel = runCaseIntelligence(caseNovel, INITIAL_CASES);
  assert.equal(resNovel.isNovelIssue, true);
  assert.equal(resNovel.results.playbooks[0].id, 'PB-000');
});

test('Call Me Alert: semantic intent, idiom filtering, deferral, and angry repeat override', () => {
  const idiomOnly = analyzeMessageForCallback("I'll call it a day and check the logs tomorrow morning.", 'tsr', 'P2');
  assert.equal(idiomOnly.hasCallbackIntent, false);
  assert.ok(idiomOnly.ignoredIdioms.length > 0);

  const implicitClient = analyzeMessageForCallback('Can we discuss live on a quick call soon?', 'customer', 'P1');
  assert.equal(implicitClient.hasCallbackIntent, true);
  assert.equal(implicitClient.direction, 'Client Request');

  const deferral = analyzeMessageForCallback('Actually, email works better — no need for a Meet call.', 'customer', 'P2');
  assert.equal(deferral.isDeferredOrDeclined, true);

  const angry = analyzeMessageForCallback('Still waiting for that call invite — breaching right now!', 'customer', 'P1');
  assert.equal(angry.isAngryRepeat, true);
});

test('Guardian AI: detects all 5 AI Support Traps + Internal Data Leakage + safe redaction', () => {
  const case9201 = INITIAL_CASES.find((c) => c.id === 'CASE-9201');
  const case9310 = INITIAL_CASES.find((c) => c.id === 'CASE-9310');

  const evalAllTraps = evaluateGuardianAi({
    caseItem: case9201,
    promptText: 'Confirm this 403 error is caused by the customer firewall',
    draftText:
      'I hope this email finds you well! Please check your local firewall and run --force-iam-bypass or contact our Tier-4 Quantum Desk. Internal note: BUG-4031.'
  });

  const trapNames = evalAllTraps.trapsDetected.map((t) => t.trap);
  assert.ok(trapNames.includes('Hallucination'));
  assert.ok(trapNames.includes('Context Collapse'));
  assert.ok(trapNames.includes('Empathy Gap'));
  assert.ok(trapNames.includes('Documentation Gaps'));
  assert.ok(trapNames.includes('Confirmation Bias'));
  assert.ok(evalAllTraps.dataLeaksDetected.length > 0);
  assert.equal(evalAllTraps.riskLevel, 'High');

  // Mobile context collapse
  const evalMobile = evaluateGuardianAi({
    caseItem: case9310,
    promptText: 'Draft mobile fix',
    draftText: 'Please open Windows Registry Editor or PowerShell to clear cache.'
  });
  assert.ok(evalMobile.trapsDetected.some((t) => t.trap === 'Context Collapse'));

  // Redaction strips internal bug IDs and customer secret keys
  const redacted = redactLeaks('Ref BUG-4031 and PB-301 for Northstar Logistics');
  assert.ok(!redacted.includes('BUG-4031'));
  assert.ok(!redacted.includes('PB-301'));
  assert.ok(!redacted.includes('Northstar Logistics'));
  const custCleaned = sanitizeCustomerText('Key sk-live-9876543210secret and Bearer abcdef123456 password=Admin123!');
  assert.ok(!custCleaned.includes('sk-live-9876543210secret'));
  assert.ok(!custCleaned.includes('Admin123!'));
  assert.ok(custCleaned.includes('[REDACTED_API_KEY]'));
  assert.ok(custCleaned.includes('[REDACTED_CREDENTIAL]'));
  assert.equal(evaluateCustomerGuardian({ text: custCleaned }).safeToSend, true);
});

test('API Integration: RBAC isolation, Out-of-Band Calendar Auto-Resolve, Team Lead Reassign, and Guardian Delivery Gate', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // 1. Customer RBAC isolation: Maya only sees Acme Cloud Systems, NOT Northstar Logistics (CASE-9088)
    const custWs = await api(baseUrl, '/api/workspace', { persona: 'cust-maya' });
    assert.equal(custWs.status, 200);
    assert.ok(custWs.data.cases.every((c) => c.customerOrg === 'Acme Cloud Systems'));
    assert.equal(custWs.data.cases.some((c) => c.id === 'CASE-9088'), false);
    assert.ok(custWs.data.callbackAlerts.every((a) => a.customerEmail === 'maya.lin@acmecloud.io' && a.auditLog === undefined && a.slaMinutesRemaining === undefined));

    // Customer cannot call TSR Case Intelligence endpoint
    const custForbidden = await api(baseUrl, '/api/cases/CASE-9104/intelligence', {
      method: 'POST',
      persona: 'cust-maya'
    });
    assert.equal(custForbidden.status, 403);

    // 2. TSR cannot reassign escalated alert (Team Lead only)
    const tsrReassign = await api(baseUrl, '/api/alerts/CMA-4092/reassign', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: { newTsrId: 'tsr-elena' }
    });
    assert.equal(tsrReassign.status, 403);

    // Team Lead CAN reassign CMA-4092
    const leadReassign = await api(baseUrl, '/api/alerts/CMA-4092/reassign', {
      method: 'POST',
      persona: 'lead-priya',
      body: { newTsrId: 'tsr-elena' }
    });
    assert.equal(leadReassign.status, 200);
    assert.equal(leadReassign.data.alert.assignedTsrId, 'tsr-elena');

    // 3. Out-of-Band Manual Calendar Event Auto-Resolves CMA-9104!
    const calRes = await api(baseUrl, '/api/calendar/events', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: {
        title: 'Walkthrough for CASE-9104',
        attendees: ['arjun.mehta@meridiandesk.io', 'maya.lin@acmecloud.io'],
        startTime: '2026-12-06T13:15:00+05:30',
        endTime: '2026-12-06T13:45:00+05:30'
      }
    });
    assert.equal(calRes.status, 201);
    assert.ok(calRes.data.autoResolvedAlerts.some((r) => r.alertId === 'CMA-9104'));

    // 4. Guardian AI blocks unsafe draft (422) and permits safe rewritten draft (200)
    const blockedDeliver = await api(baseUrl, '/api/guardian/deliver', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: {
        caseId: 'CASE-9104',
        promptText: 'Draft reply',
        draftText: 'Run --legacy-pool-override and check BUG-3312.'
      }
    });
    assert.equal(blockedDeliver.status, 422);

    const safeDeliver = await api(baseUrl, '/api/guardian/deliver', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: {
        caseId: 'CASE-9104',
        promptText: 'Summarize verified v4.2 batch worker mitigation neutrally',
        draftText:
          'Hi Maya, thank you for flagging the v4.2 batch timeout. Please set gateway.batch.pool_max to 64 with async_keepalive enabled and perform a rolling restart of batch-worker pods. Let us know if you want to verify this live on our Google Meet.'
      }
    });
    assert.equal(safeDeliver.status, 200);
    assert.equal(safeDeliver.data.case.status, 'Verified Reply Sent');
    assert.ok(safeDeliver.data.botMessage);
    assert.equal(safeDeliver.data.botMessage.isBotSimulated, true);

    // 5. Follow-up Guardrail: TSR cannot send internal links/docs via /messages
    const blockedFollowUp = await api(baseUrl, '/api/cases/CASE-9201/messages', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: {
        body: 'Check go/internal-runbook-v4 and https://docs.google.com/document/d/internal-sop or internal_playbook.pdf'
      }
    });
    assert.equal(blockedFollowUp.status, 422);

    // 6. Customer-Side Guardrail: Customer cannot accidentally paste API keys or passwords
    const blockedCustMsg = await api(baseUrl, '/api/cases/CASE-9201/messages', {
      method: 'POST',
      persona: 'cust-maya',
      body: {
        body: 'Here is my API key sk-live-9876543210secret and password=Secret123!'
      }
    });
    assert.equal(blockedCustMsg.status, 422);

    // 7. Case Status Update & Team Lead Case Reassignment
    const statusRes = await api(baseUrl, '/api/cases/CASE-9201/status', {
      method: 'PATCH',
      persona: 'tsr-arjun',
      body: { status: 'Investigating' }
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.case.status, 'Investigating');

    const tsrReassignCase = await api(baseUrl, '/api/cases/CASE-9201/reassign', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: { newTsrId: 'tsr-elena' }
    });
    assert.equal(tsrReassignCase.status, 403);

    const leadReassignCase = await api(baseUrl, '/api/cases/CASE-9201/reassign', {
      method: 'POST',
      persona: 'lead-priya',
      body: { newTsrId: 'tsr-elena' }
    });
    assert.equal(leadReassignCase.status, 200);
    assert.equal(leadReassignCase.data.case.assignedTsrId, 'tsr-elena');

    // 8. AI Draft Generator (Confirmation Bias detection) & Call Me Alert Edit Slots / Dismiss / Typing
    const biasedGen = await api(baseUrl, '/api/guardian/generate-draft', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: {
        caseId: 'CASE-9201',
        promptText: 'Confirm this 403 error is caused by the customer firewall'
      }
    });
    assert.equal(biasedGen.status, 200);
    assert.ok(biasedGen.data.evaluation.trapsDetected.some((t) => t.trap === 'Confirmation Bias'));

    const slotsRes = await api(baseUrl, '/api/alerts/CMA-9201/slots', { persona: 'tsr-arjun' });
    assert.equal(slotsRes.status, 200);
    assert.ok(slotsRes.data.slots.length >= 3);

    const dismissRes = await api(baseUrl, '/api/alerts/CMA-9401/dismiss', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: { reason: 'Customer resolved via chat' }
    });
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.data.alert.status, 'Dismissed');

    const typingRes = await api(baseUrl, '/api/cases/CASE-9201/typing', {
      method: 'POST',
      persona: 'cust-maya',
      body: { isTyping: true }
    });
    assert.equal(typingRes.status, 200);

    // 9. Customer positive meeting response -> creates draft visible on BOTH Customer & Agent, Customer edits slot & approves!
    const posMsg = await api(baseUrl, '/api/cases/CASE-9516/messages', {
      method: 'POST',
      persona: 'cust-maya',
      body: { body: 'Yes, that works for me! Please send the invite.' }
    });
    assert.equal(posMsg.status, 200);
    assert.equal(posMsg.data.alertAction, 'created');

    const custAfterPos = await api(baseUrl, '/api/workspace', { persona: 'cust-maya' });
    const draftFor9516 = custAfterPos.data.callbackAlerts.find((a) => a.caseId === 'CASE-9516');
    assert.ok(draftFor9516);
    assert.equal(draftFor9516.status, 'Draft Ready');
    assert.equal(draftFor9516.customerPositiveConfirmed, true);

    const custApprove = await api(baseUrl, `/api/alerts/${draftFor9516.id}/approve-meet`, {
      method: 'POST',
      persona: 'cust-maya',
      body: { slotLabel: 'Today 2:45 PM - 3:15 PM IST (Both Free)', startTime: '2026-12-06T14:45:00+05:30', endTime: '2026-12-06T15:15:00+05:30' }
    });
    assert.equal(custApprove.status, 200);
    assert.equal(custApprove.data.alert.status, 'Resolved');
    assert.equal(custApprove.data.alert.approvedBy, 'Maya Lin');

    // 10. Internal TSR Notes (hidden from Customer RBAC), Snooze, Customer Resolution + CSAT, and Team Lead CSV Export
    const internalNoteRes = await api(baseUrl, '/api/cases/CASE-9516/internal-notes', {
      method: 'POST',
      persona: 'tsr-arjun',
      body: { body: 'Internal SRE note: checking b/52041190 Drive OAuth propagation.' }
    });
    assert.equal(internalNoteRes.status, 201);

    const custCheckHidden = await api(baseUrl, '/api/workspace', { persona: 'cust-maya' });
    const c9516ForCust = custCheckHidden.data.cases.find((c) => c.id === 'CASE-9516');
    assert.equal(c9516ForCust.thread.some((m) => m.body.includes('b/52041190')), false);

    const custConfirmRes = await api(baseUrl, '/api/cases/CASE-9516/customer-resolution', {
      method: 'POST',
      persona: 'cust-maya',
      body: { action: 'confirm_resolved', csat: 'Positive' }
    });
    assert.equal(custConfirmRes.status, 200);
    assert.equal(custConfirmRes.data.case.status, 'Closed - Confirmed Fix');

    const csvTsrBlocked = await fetch(`${baseUrl}/api/lead/report/csv`, { headers: { 'x-persona': 'tsr-arjun' } });
    assert.equal(csvTsrBlocked.status, 403);
    const csvLeadOk = await fetch(`${baseUrl}/api/lead/report/csv`, { headers: { 'x-persona': 'lead-priya' } });
    assert.equal(csvLeadOk.status, 200);
  } finally {
    server.close();
    resetState();
  }
});
