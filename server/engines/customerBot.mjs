// Automated Customer Simulator Bot
// Generates context-aware customer responses in real time whenever a TSR sends a reply
// across Chat or Email cases, reacting to fixes, Meet requests, log requests, or missed constraints.

export function generateCustomerBotReply({ caseItem, tsrMessage, intelligenceResult }) {
  const msg = String(tsrMessage || '').toLowerCase();
  const threadLen = (caseItem.thread || []).length;
  const component = caseItem.component;

  // 1. If TSR sent a Google Meet / callback promise
  if (/google meet|calendar invite|hop on a call|call you|schedule.*call/i.test(msg) && !/pool_max|enterprise-structured-v2|drive\.readonly|billing console/i.test(msg)) {
    return {
      delayMs: 700,
      body: `Thanks! Yes, please go ahead and send the Google Meet invite for today so we can review ${caseItem.id} live. Let me know once it's on my calendar.`
    };
  }

  // 2. If TSR accidentally mentioned firewall / wrong OS (e.g. if bypassed or via raw chat)
  if (/firewall/i.test(msg) && /no firewall/i.test((caseItem.constraints || []).join(' ').toLowerCase())) {
    return {
      delayMs: 700,
      body: `Wait — as I mentioned earlier, we have NOT changed any firewall rules on our side. This looks like a server-side ${caseItem.errorFamily || '403'} entitlement issue. Can you double check?`
    };
  }

  if (/windows|powershell|registry/i.test(msg) && /mobile/i.test(component.toLowerCase())) {
    return {
      delayMs: 700,
      body: `Hold on, this issue is on our Android/iOS Mobile App (${caseItem.version}), not Windows desktop. Do you have mobile-specific steps?`
    };
  }

  // 3. Domain-specific realistic verification reactions when TSR sends the grounded fix
  if (/pool_max|keepalive|batch-worker/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Just applied gateway.batch.pool_max=64 and restarted the batch-worker pods on ${caseItem.version}. The test sync just passed 80% and hit 94% without timing out! Can we hop on a quick 10-min Google Meet to confirm monitoring thresholds?`
    };
  }

  if (/billing console|re-link|billing account|iam cache/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Our Billing Admin just re-linked the active Cloud Billing ID and refreshed IAM cache. The 403 Permission Denied error cleared across NotebookLM and Gemini APIs! Thanks for pinpointing that.`
    };
  }

  if (/manual settlement|orchestration|24-hour|finance/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Yes, our cancellation timestamp was 6 hours after renewal (within 24 hours). Here is our orchestration trace ID: tx_orch_88412a. Can you confirm once Finance Manual Settlement posts, or give me a quick call if anything else is needed?`
    };
  }

  if (/drive\.readonly|app access control|context-aware|notebooklm/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Our Workspace Admin added drive.readonly to the Trusted App Access Control allowlist for NotebookLM. After signing back in, Google Drive sources are now showing up! Appreciate the fast fix.`
    };
  }

  if (/enterprise-structured-v2|model armor|delimiter/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Switched our Model Armor template to enterprise-structured-v2 as suggested. The structured JSON tool schemas are passing cleanly now without triggering false-positive Security Policy Violations.`
    };
  }

  if (/concurrency_lock|skill\.md|frontmatter|roles\/aiplatform/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Enabled concurrency_lock=true on our Cloud Run MCP proxy and fixed the lowercase name field in SKILL.md. Workflow Builder just published our agent successfully!`
    };
  }

  if (/saml|acs|entityid|cookie/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Updated the SAML EntityID and ACS URL to the canonical primary domain and cleared session cookies. The 302/307 redirect loop is gone.`
    };
  }

  if (/diagnostic bundle|build hash|har|novel/i.test(msg)) {
    return {
      delayMs: 800,
      body: `Got it — attaching the ARM64 Linux kernel/driver details and HAR trace now. Since this is a brand-new issue, can someone jump on a quick Google Meet with our kiosk engineer today?`
    };
  }

  // 4. Generic conversational progression
  if (threadLen <= 2) {
    const topHint = intelligenceResult?.signals?.symptoms?.[0] || caseItem.component;
    return {
      delayMs: 750,
      body: `Thanks for looking into ${topHint} on ${caseItem.version}. Could you share the exact configuration steps we should apply—or can we hop on a quick Google Meet to walk through it live?`
    };
  }

  return {
    delayMs: 750,
    body: `Thanks ${caseItem.customerName ? '' : ''}—I've shared those details with our engineering team on ${caseItem.environment}. Will update here as soon as we verify the result.`
  };
}
