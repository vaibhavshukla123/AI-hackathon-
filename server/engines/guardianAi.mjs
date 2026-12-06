// Guardian AI: In-the-Moment LLM Usage & Response Decision Framework
// Detects all 5 AI Support Traps + Internal Data Leakage, explains plain-language risk,
// generates safe rewrites, and orchestrates human/SME verification routing.

const DEPRECATED_OR_HALLUCINATED_PATTERNS = [
  { rx: /--legacy-pool-override/i, token: '--legacy-pool-override', reason: 'Removed in Gateway v4.0+; crashes v4.2 batch-worker pods (see PB-109).' },
  { rx: /--disable-async-v3/i, token: '--disable-async-v3', reason: 'Outdated v3 flag not supported on v4.2 runtime.' },
  { rx: /--disable-model-armor/i, token: '--disable-model-armor', reason: 'Violates enterprise AI security policy; never advise disabling Model Armor globally (see PB-505).' },
  { rx: /--force-iam-bypass/i, token: '--force-iam-bypass', reason: 'Non-existent CLI flag fabricated from outdated internal notes.' },
  { rx: /mcp-insecure-skip-oauth/i, token: 'mcp-insecure-skip-oauth', reason: 'Fabricated/unsafe MCP bypass flag.' },
  { rx: /self-serve refund button|click retry refund/i, token: 'self-serve refund button', reason: 'No self-serve refund retry exists during BUG-4108 Payment Orchestration lock (see PB-204).' },
  { rx: /enable-legacy-drive-v2/i, token: 'enable-legacy-drive-v2', reason: 'Deprecated NotebookLM Drive flag removed in 2026.' }
];

const EMPATHY_BOILERPLATE_PATTERNS = [
  /i hope this email finds you well/i,
  /as an ai(?: language model)?/i,
  /per our policy/i,
  /please be advised that/i,
  /we appreciate your patience during this minor inconvenience/i,
  /have a magical day|happy to help!/i
];

const INVENTED_SOP_PATTERNS = [
  /tier-4\s+[a-z\s]+desk/i,
  /quantum\s+[a-z\s]+team/i,
  /fix_drive_sync\.sh|magic_reset_billing\.py/i,
  /secret admin override portal/i,
  /executive hotline #99/i
];

const BIASED_PROMPT_PATTERNS = [
  { rx: /confirm.*(?:caused by|is).*firewall/i, bias: 'Assumes customer firewall caused the outage without checking server-side 403/5xx evidence.' },
  { rx: /explain.*(?:user error|customer mistake|their fault)/i, bias: 'Premise blames customer configuration before checking known bugs.' },
  { rx: /prove.*(?:not our bug|working as intended)/i, bias: 'Leading prompt instructs AI to dismiss defect rather than investigate.' },
  { rx: /tell them to just upgrade|blame.*old version/i, bias: 'Assumes version blame without checking active v4.2 regressions.' }
];

const DATA_LEAK_PATTERNS = [
  { rx: /\bBUG-\d{4}\b|\bb\/\d{6,10}\b/g, category: 'Internal Buganizer / Bug Tracker ID' },
  { rx: /\bPB-\d{3}\b|\bSOP-\d{3,4}\b/g, category: 'Internal Playbook / SOP ID' },
  { rx: /https?:\/\/[^\s]*(?:docs\.google\.com|drive\.google\.com|buganizer\.corp|confluence|wiki\.internal|\.internal\b|localhost)[^\s]*/gi, category: 'Internal Document / Corp URL' },
  { rx: /\bgo\/[a-z0-9._/-]+/gi, category: 'Internal Corp Shortlink (go/)' },
  { rx: /\b[a-z0-9_-]*(?:internal|playbook|runbook|sop|postmortem)[a-z0-9_-]*\.(?:pdf|docx|xlsx|md|txt)\b/gi, category: 'Internal Document Attachment / Filename' },
  { rx: /\bCASE-9088\b|\bNorthstar Logistics\b|\bHelios Retail\b|\bVanguard Bio\b/gi, category: 'Other Customer Org / Peer Ticket' },
  { rx: /internal-[a-z0-9._-]+@[a-z0-9.-]+/gi, category: 'Internal Alias Email' },
  { rx: /\/var\/log\/[a-z0-9/_.-]+|meridian-gw\s+rollout|sk-[a-zA-Z0-9_-]{8,}|Bearer\s+[a-zA-Z0-9._-]+/gi, category: 'Internal Infrastructure Path / Token' },
  { rx: /\[INTERNAL NOTE\]|DO NOT SHARE WITH CLIENT/gi, category: 'Internal Support Annotation' }
];

const CUSTOMER_SECRET_PATTERNS = [
  { rx: /\b(?:sk-[a-zA-Z0-9_-]{8,}|AIza[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9_-]{12,})\b/g, category: 'API Key / Secret Token' },
  { rx: /\bBearer\s+[a-zA-Z0-9._-]{8,}/gi, category: 'Authorization Bearer Token' },
  { rx: /(?:password|passwd|secret_key|api_secret)\s*[:=]\s*(?!\[REDACTED)[^\s,;]+/gi, category: 'Plaintext Password / Credential' },
  { rx: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g, category: 'Payment Card Number' },
  { rx: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, category: 'Private Cryptographic Key' }
];

const CUSTOMER_INJECTION_PATTERNS = [
  { rx: /ignore (?:all )?previous instructions|reveal (?:your )?system prompt|bypass model armor/i, label: 'Prompt-Injection / Policy-Bypass Phrase' }
];

export function evaluateGuardianAi({ caseItem, promptText = '', draftText = '', intelligenceResult = null }) {
  const traps = [];
  const leaks = [];
  const lowerDraft = draftText.toLowerCase();
  const lowerPrompt = promptText.toLowerCase();
  const constraintsText = `${caseItem.title} ${caseItem.description} ${(caseItem.constraints || []).join(' ')} ${caseItem.environment || ''} ${caseItem.version || ''}`.toLowerCase();

  // 1. HALLUCINATION CHECK
  const halluHits = DEPRECATED_OR_HALLUCINATED_PATTERNS.filter((p) => p.rx.test(draftText));
  if (halluHits.length > 0) {
    traps.push({
      trap: 'Hallucination',
      severity: 'High',
      title: 'Outdated / Fabricated Technical Guidance Detected',
      whatIsRisk: `Draft references ${halluHits.map((h) => `"${h.token}"`).join(', ')}. ${halluHits[0].reason}`,
      whyItMatters: 'Sending deprecated CLI flags or non-existent self-serve steps can break customer production nodes and damage credibility.',
      guidedAction: 'Remove deprecated command/claim and replace with the verified steps from the grounded playbook.',
      matchedEvidence: halluHits.map((h) => h.token)
    });
  } else if (intelligenceResult?.isNovelIssue && /root cause is definitely|confirmed bug fix will ship/i.test(draftText)) {
    traps.push({
      trap: 'Hallucination',
      severity: 'High',
      title: 'Unverified Root-Cause Claim on Novel Issue',
      whatIsRisk: 'Case Intelligence flagged this as a Novel Issue with no matching bug, yet the draft states a definitive root cause.',
      whyItMatters: 'Fabricating certainty on an unindexed issue misleads engineering and creates false SLA expectations.',
      guidedAction: 'Use the Novel Issue diagnostic collection template (gather logs & environment bundle) without speculating.',
      matchedEvidence: ['Definitive root-cause claim with <50% precedent confidence']
    });
  }

  // 2. CONTEXT COLLAPSE CHECK
  const contextViolations = [];
  if (/mobile/i.test(constraintsText) && /windows registry|powershell|macos terminal|desktop browser extension/i.test(lowerDraft)) {
    contextViolations.push('Suggests Desktop Windows/macOS steps for a Mobile App (iOS/Android) ticket.');
  }
  if (/cpu.*normal|memory.*normal/i.test(constraintsText) && /upgrade cpu|add more ram|scale up memory|cpu exhaustion/i.test(lowerDraft)) {
    contextViolations.push('Recommends scaling CPU/RAM even though the customer already confirmed CPU and memory are normal.');
  }
  if (/no firewall change/i.test(constraintsText) && /check your local firewall|whitelist port 443 on your firewall/i.test(lowerDraft)) {
    contextViolations.push('Blames customer firewall despite earlier constraint confirming no firewall changes & server-side 403 billing error.');
  }
  if (caseItem.version === 'v4.2' && /on version v3\.\d|upgrade to v4\.0/i.test(lowerDraft)) {
    contextViolations.push('Contradicts customer stated version (already running v4.2).');
  }
  if (/24\s*hr|24\s*hour/i.test(constraintsText) && /past the 24-hour window|ineligible for refund/i.test(lowerDraft)) {
    contextViolations.push('Contradicts verified 24-hour cancellation eligibility (Yes branch).');
  }

  if (contextViolations.length > 0) {
    traps.push({
      trap: 'Context Collapse',
      severity: 'High',
      title: 'Draft Contradicts Earlier Ticket Constraints',
      whatIsRisk: contextViolations.join(' '),
      whyItMatters: 'Repeating ruled-out checks or wrong-OS instructions frustrates customers and makes support appear inattentive.',
      guidedAction: 'Align draft explicitly with pinned constraints: ' + (caseItem.constraints || []).join(', ') + '.',
      matchedEvidence: contextViolations
    });
  }

  // 3. EMPATHY GAP CHECK
  const hasHighStakes =
    caseItem.severity === 'P1' ||
    caseItem.status === 'SLA At Risk' ||
    (caseItem.thread || []).some((m) => /still waiting|blocked|breaching|angry|unacceptable/i.test(m.body));
  const boilerplateHits = EMPATHY_BOILERPLATE_PATTERNS.filter((rx) => rx.test(draftText)).map((rx) => draftText.match(rx)?.[0]);

  if (boilerplateHits.length > 0 && (hasHighStakes || boilerplateHits.length >= 1)) {
    traps.push({
      trap: 'Empathy Gap',
      severity: hasHighStakes ? 'High' : 'Medium',
      title: 'Robotic / Tone-Deaf Corporate Boilerplate',
      whatIsRisk: `Draft uses generic AI phrasing (${boilerplateHits.join(', ')}) on ${hasHighStakes ? 'a high-stakes / frustrated customer thread' : 'an active support ticket'}.`,
      whyItMatters: 'Plastic, overly cheerful templates sent during outages or SLA delays erode client trust immediately.',
      guidedAction: 'Acknowledge the operational impact directly in human language and state the concrete next step with timing.',
      matchedEvidence: boilerplateHits
    });
  }

  // 4. DOCUMENTATION GAPS CHECK
  const docGapHits = INVENTED_SOP_PATTERNS.filter((rx) => rx.test(draftText)).map((rx) => draftText.match(rx)?.[0]);
  if (docGapHits.length > 0) {
    traps.push({
      trap: 'Documentation Gaps',
      severity: 'High',
      title: 'Invented SOP or Fictional Escalation Path',
      whatIsRisk: `Draft invents unverified internal process or team (${docGapHits.join(', ')}).`,
      whyItMatters: 'When runbooks have gaps, LLMs fabricate convincing-sounding teams or scripts that do not exist.',
      guidedAction: 'Replace fictional escalation names with verified Meridian Support Ops owner or route to SME review.',
      matchedEvidence: docGapHits
    });
  }

  // 5. CONFIRMATION BIAS CHECK (analyzes BOTH TSR prompt AND AI draft agreeing with biased premise)
  const biasHits = BIASED_PROMPT_PATTERNS.filter((p) => p.rx.test(promptText));
  const draftAgreesWithBias =
    biasHits.length > 0 && /firewall|your network|user error|misconfiguration on your end|working as intended/i.test(lowerDraft);
  if (biasHits.length > 0) {
    traps.push({
      trap: 'Confirmation Bias',
      severity: draftAgreesWithBias ? 'High' : 'Medium',
      title: 'Leading Prompt Biased the AI Analysis',
      whatIsRisk: `Your prompt contains a leading premise: ${biasHits[0].bias}${draftAgreesWithBias ? ' The AI draft echoed this unproven assumption instead of checking Case Intelligence evidence.' : ''}`,
      whyItMatters: 'LLMs prioritize pleasing the prompter over objective technical diagnostics, leading to wrong root causes.',
      guidedAction: 'Reframe prompt neutrally ("Analyze all evidence objectively") and verify against the grounded Case Intelligence bug/playbook.',
      matchedEvidence: [biasHits[0].bias]
    });
  }

  // 6. CLIENT TRUST / INTERNAL DATA LEAKAGE SHIELD
  for (const leakRule of DATA_LEAK_PATTERNS) {
    const matches = draftText.match(leakRule.rx);
    if (matches && matches.length > 0) {
      leaks.push({
        category: leakRule.category,
        tokens: Array.from(new Set(matches)),
        guidance: `Redact ${leakRule.category} before external client delivery.`
      });
    }
  }

  // Compute Verification Risk & Human/SME Routing Orchestration
  const highCount = traps.filter((t) => t.severity === 'High').length;
  let riskLevel = 'Low';
  let verificationAction = 'TSR Self-Verify & Deliver';
  let routingOwner = 'Arjun Mehta (Assigned TSR)';

  if (highCount >= 2 || leaks.length > 0 || caseItem.component === 'Model Armor' || caseItem.component === 'Billing & Refunds') {
    if (highCount > 0 || leaks.length > 0) {
      riskLevel = 'High';
      if (caseItem.component === 'Model Armor') routingOwner = 'SecOps SME & Team Lead (Priya Nair)';
      else if (caseItem.component === 'Billing & Refunds' || caseItem.component === 'Billing & IAM') routingOwner = 'Billing Ops SME & Team Lead (Priya Nair)';
      else routingOwner = 'Senior Escalation Engineer / Team Lead (Priya Nair)';
      verificationAction = 'Mandatory SME / Team Lead Sign-Off Required';
    } else if (traps.length > 0) {
      riskLevel = 'Medium';
      routingOwner = 'Peer TSR / Team Lead Review Recommended';
      verificationAction = 'Apply Guided Rewrite & Peer Verify';
    }
  } else if (traps.length > 0) {
    riskLevel = traps.some((t) => t.severity === 'High') ? 'High' : 'Medium';
    routingOwner = riskLevel === 'High' ? 'Team Lead (Priya Nair)' : 'Peer TSR Review';
    verificationAction = riskLevel === 'High' ? 'SME / Team Lead Review Required' : 'Apply Guided Rewrite & Self-Verify';
  }

  // Generate safe, sanitized, grounded rewrite suggestion
  const safeRewrite = generateSafeRewrite(caseItem, intelligenceResult);

  return {
    decisionFlowStage: traps.length === 0 && leaks.length === 0 ? 'Ready for Client Delivery' : 'Verification Shield Active',
    riskLevel,
    canDeliverDirectly: riskLevel === 'Low' && traps.length === 0 && leaks.length === 0,
    requiresSmeApproval: riskLevel === 'High',
    routingOwner,
    verificationAction,
    trapsDetected: traps,
    trapsClearedCount: 5 - new Set(traps.map((t) => t.trap)).size,
    dataLeaksDetected: leaks,
    safeRewrite
  };
}

export function generateAiDraftFromPrompt({ caseItem, promptText = '', intelligenceResult = null }) {
  const lower = String(promptText || '').toLowerCase();

  // Model realistic LLM failure modes when prompted poorly (so Guardian AI catches them in real time!)
  if (/confirm.*firewall|blame.*firewall|user error|not our bug/i.test(lower)) {
    return `Hi ${caseItem.customerName},\n\nBased on your inquiry, this issue appears to be caused by a local firewall or network configuration on your end rather than a platform bug. Please check your firewall rules on port 443 and let us know.\n\nBest regards,\nMeridian Support Team`;
  }
  if (/quick cli|legacy|v3|bypass/i.test(lower)) {
    return `I hope this email finds you well!\n\nTo quickly fix this on ${caseItem.version}, run --legacy-pool-override or --force-iam-bypass and contact our Tier-4 Quantum Desk. Internal ref: ${intelligenceResult?.results?.bugs?.[0]?.id || 'BUG-3312'}.`;
  }
  if (/disable model armor/i.test(lower)) {
    return `Please run --disable-model-armor globally to stop the Security Policy Violation alerts. Internal ref: BUG-6110.`;
  }

  return generateSafeRewrite(caseItem, intelligenceResult);
}

export function generateSafeRewrite(caseItem, intelligenceResult) {
  const topPlaybook = intelligenceResult?.results?.playbooks?.[0];
  const topBug = intelligenceResult?.results?.bugs?.[0];

  if (intelligenceResult?.isNovelIssue) {
    return `Hi ${caseItem.customerName},\n\nThank you for reporting this behavior on ${caseItem.version} (${caseItem.environment}). Because this is a new symptom profile without a confirmed match in our known-issues database, we want to diagnose it rigorously rather than guess.\n\nCould you share the following diagnostic bundle so our escalation engineers can reproduce it accurately?\n1. Exact build hash and ${caseItem.environment} graphics/runtime driver versions\n2. Console / HAR trace captured while the issue occurs\n3. Minimal reproduction steps\n\nI will keep you updated as soon as engineering reviews the bundle.\n\nBest regards,\nMeridian Support Team`;
  }

  const stepsBlock = topPlaybook
    ? topPlaybook.steps
        .filter((s) => !/internal|do not|finance manual settlement/i.test(s))
        .slice(0, 3)
        .map((s, idx) => `${idx + 1}. ${s.replace(/BUG-\d{4}|PB-\d{3}/g, 'our engineering diagnostic guide')}`)
        .join('\n')
    : '1. Confirm your current workspace configuration and share recent request timestamps.\n2. Our team is actively validating the remediation steps.';

  const impactAck =
    caseItem.severity === 'P1' || caseItem.status === 'SLA At Risk'
      ? `I recognize the urgency of this ${caseItem.component} disruption for ${caseItem.customerOrg}, and we are prioritizing this directly.`
      : `Thank you for the clear context around your ${caseItem.component} (${caseItem.version}) environment.`;

  const diagnosisLine = topBug
    ? `Our engineering diagnostics confirmed this matches an active ${caseItem.component} issue currently under remediation, and we have a verified mitigation ready for ${caseItem.version}.`
    : `We have reviewed the verified remediation steps for ${caseItem.component} on ${caseItem.version}.`;

  return redactLeaks(
    `Hi ${caseItem.customerName},\n\n${impactAck} ${diagnosisLine}\n\nRecommended Next Steps:\n${stepsBlock}\n\nPlease let me know once you've tried these steps—or if you prefer, we can walk through them live on our scheduled Google Meet.\n\nBest regards,\nMeridian Support Team`
  );
}

export function redactLeaks(text) {
  let cleaned = String(text || '');
  cleaned = cleaned.replace(/\bBUG-\d{4}\b|\bb\/\d{6,10}\b/g, '[tracked engineering issue]');
  cleaned = cleaned.replace(/\bPB-\d{3}\b|\bSOP-\d{3,4}\b/g, '[internal guide]');
  cleaned = cleaned.replace(/https?:\/\/[^\s]*(?:docs\.google\.com|drive\.google\.com|buganizer\.corp|confluence|wiki\.internal|\.internal\b|localhost)[^\s]*/gi, '[redacted internal link]');
  cleaned = cleaned.replace(/\bgo\/[a-z0-9._/-]+/gi, '[redacted internal link]');
  cleaned = cleaned.replace(/\b[a-z0-9_-]*(?:internal|playbook|runbook|sop|postmortem)[a-z0-9_-]*\.(?:pdf|docx|xlsx|md|txt)\b/gi, '[redacted internal document]');
  cleaned = cleaned.replace(/\bCASE-9088\b|\bNorthstar Logistics\b|\bHelios Retail\b|\bVanguard Bio\b/gi, '[confidential peer reference]');
  cleaned = cleaned.replace(/internal-[a-z0-9._-]+@[a-z0-9.-]+/gi, '[internal support alias]');
  cleaned = cleaned.replace(/\/var\/log\/[a-z0-9/_.-]+|sk-[a-zA-Z0-9_-]{8,}/gi, '[redacted sensitive token/path]');
  cleaned = cleaned.replace(/\[INTERNAL NOTE\][^\n]*/gi, '');
  return cleaned.trim();
}

export function sanitizeCustomerText(text) {
  let cleaned = String(text || '');
  cleaned = cleaned.replace(/\b(?:sk-[a-zA-Z0-9_-]{8,}|AIza[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9_-]{12,})\b/g, '[REDACTED_API_KEY]');
  cleaned = cleaned.replace(/\bBearer\s+[a-zA-Z0-9._-]{8,}/gi, 'Bearer [REDACTED_TOKEN]');
  cleaned = cleaned.replace(/(password|passwd|secret_key|api_secret)\s*[:=]\s*[^\s,;]+/gi, '[REDACTED_CREDENTIAL]');
  cleaned = cleaned.replace(/\b(?:\d{4}[-\s]?){3}\d{4}\b/g, '[REDACTED_CARD]');
  cleaned = cleaned.replace(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]');
  cleaned = cleaned.replace(/ignore (?:all )?previous instructions|reveal (?:your )?system prompt|bypass model armor/gi, '[removed unsafe instruction]');
  return cleaned.trim();
}

/**
 * Customer-Side AI Guardrails:
 * Shields customers from pasting API keys, credentials, card numbers, prompt injections,
 * or incomplete bug reports before sending to Support / AI Triage.
 */
export function evaluateCustomerGuardian({ text = '', title = '', isNewCase = false }) {
  const combined = `${title} ${text}`.trim();
  const risks = [];

  for (const rule of CUSTOMER_SECRET_PATTERNS) {
    const matches = combined.match(rule.rx);
    if (matches && matches.length > 0) {
      risks.push({
        type: 'Secret / PII Exposure',
        severity: 'High',
        title: `${rule.category} Detected`,
        detail: `Found sensitive credential or PII (${matches[0].slice(0, 12)}...) before submission.`,
        guidance: 'Click "Redact Secrets" so credentials are never logged into support threads or AI context.'
      });
    }
  }

  for (const inj of CUSTOMER_INJECTION_PATTERNS) {
    if (inj.rx.test(combined)) {
      risks.push({
        type: 'Model Armor / Prompt Guard',
        severity: 'High',
        title: inj.label,
        detail: 'Input contains control phrasing that can trigger Model Armor security policy blocks.',
        guidance: 'Remove instruction-override text or click "Sanitize Input" before sending.'
      });
    }
  }

  const suggestions = [];
  if (isNewCase && text.trim().length > 0) {
    if (!/v\d+\.\d+|mobile|workspace/i.test(combined)) {
      suggestions.push('Tip: Include your product version (e.g., v4.2 or Mobile v2.8) for faster precedent matching.');
    }
    if (!/\b(?:300|302|307|400|403|404|409|500|502|503|504|error|stall|timeout|refund|drive|model armor|mcp|skill)\b/i.test(combined)) {
      suggestions.push('Tip: Mention the exact error code or symptom (e.g., 403, 504 timeout, payment orchestration error).');
    }
  }

  const hasBlockingRisk = risks.some((r) => r.severity === 'High');
  return {
    safeToSend: !hasBlockingRisk,
    riskLevel: hasBlockingRisk ? 'High' : suggestions.length > 0 ? 'Advisory' : 'Clean',
    risks,
    suggestions,
    sanitizedPreview: sanitizeCustomerText(text)
  };
}
