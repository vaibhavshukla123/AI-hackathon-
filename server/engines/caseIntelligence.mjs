import { KNOWN_BUGS, PLAYBOOKS, HISTORICAL_CASES } from '../data/seedData.mjs';
import { redactLeaks } from './guardianAi.mjs';

// Symptom-to-Root-Cause semantic synonyms (bridges plain customer language to internal technical terms)
const SEMANTIC_BRIDGES = [
  {
    customerTerms: ['export hangs', 'reports hang', 'stalls at 80', 'stall at 80%', 'batch sync', 'timeout', 'timed out', 'stalling'],
    technicalConcepts: ['thread-pool starvation', 'connection pool exhaustion', 'async batch worker', 'poolacquiretimeout', '504', '500', 'batch sync stall', '80%']
  },
  {
    customerTerms: ['permission denied', 'access blocked', 'forbidden', 'billing disabled', 'locked out', 'cannot open'],
    technicalConcepts: ['403', 'billing disabled', 'iam entitlement', 'soft-hold', 'permission denied']
  },
  {
    customerTerms: ['redirect loop', 'keeps refreshing', 'too many redirects', 'bounce login', '300 error', '302', '307'],
    technicalConcepts: ['300', '302', '307', 'redirect loop', 'saml', 'sso', 'domain alias']
  },
  {
    customerTerms: ['cancelled same day', 'within 24', '24 hr', '24 hour', 'refund failed', 'money not returned', 'orchestration error'],
    technicalConcepts: ['refund', '24 hr cancellation', 'payment orchestration error', 'idempotency', 'manual settlement']
  },
  {
    customerTerms: ['drive greyed out', 'drive missing', 'cannot pick drive', 'drive not available', 'notebook lm', 'notebooklm'],
    technicalConcepts: ['notebooklm', 'drive not available', 'drive.readonly', 'oauth scope', 'context-aware access']
  },
  {
    customerTerms: ['security policy violation', 'prompt rejected', 'safety block', 'model armor'],
    technicalConcepts: ['model armor', 'security policy violation', 'pi_and_jailbreak', 'enterprise-structured-v2']
  },
  {
    customerTerms: ['mcp', 'connector failing', 'skill not loading', 'skill.md', 'agent creation', 'workflow builder'],
    technicalConcepts: ['mcp connector', 'oauth refresh', 'skills issue', 'agent creation', 'concurrency_lock']
  },
  {
    customerTerms: ['mobile', 'android', 'ios', 'phone app', 'offline upload'],
    technicalConcepts: ['mobile app', 'mobile crash', 'offline sync', 'mobile v2.9.4']
  },
  {
    customerTerms: ['remove primary admin', 'admin left', 'usage dashboard', 'seat usage', 'video aspect ratio', '9:16', 'increase seats', 'reduce seats'],
    technicalConcepts: ['remove primary admin', 'admin dashboard', 'usage', 'aspect ratio', 'increase seats', 'reduce seats', 'feature request']
  }
];

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'have', 'your', 'our', 'not',
  'are', 'was', 'were', 'when', 'after', 'before', 'been', 'being', 'about', 'can', 'could',
  'would', 'should', 'will', 'all', 'any', 'but', 'even', 'though', 'just', 'here', 'there',
  'they', 'them', 'their', 'what', 'which', 'who', 'how', 'why', 'see', 'get', 'getting', 'got'
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9.\-_/%\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

/**
 * STAGE 1: Diagnostic Signal Extraction
 */
export function extractDiagnosticSignals(caseItem) {
  const fullText = `${caseItem.title || ''} ${caseItem.description || ''} ${(caseItem.constraints || []).join(' ')}`.toLowerCase();

  // Version extraction
  const versionMatch = fullText.match(/v\d+\.\d+(?:\.\d+)?(?:-rc\d+)?|mobile v\d+\.\d+(?:\.\d+)?|workspace-\d{4}\.\d+/i);
  const detectedVersion = caseItem.version || (versionMatch ? versionMatch[0] : 'v4.2');

  // Error family detection (300, 400, 500)
  let errorFamily = caseItem.errorFamily && caseItem.errorFamily !== 'None' ? caseItem.errorFamily : null;
  if (!errorFamily) {
    if (/\b(300|301|302|307|308|redirect loop)\b/i.test(fullText)) errorFamily = '300';
    else if (/\b(400|401|403|404|409|429|permission denied|policy violation)\b/i.test(fullText)) errorFamily = '400';
    else if (/\b(500|502|503|504|timeout|stall|orchestration error|crash)\b/i.test(fullText)) errorFamily = '500';
    else errorFamily = 'None';
  }

  // Component detection
  let component = caseItem.component;
  if (!component || component === 'Auto') {
    if (/notebooklm|notebook lm|drive not av/i.test(fullText)) component = 'NotebookLM';
    else if (/model armor|security policy violation/i.test(fullText)) component = 'Model Armor';
    else if (/mcp|skill|agent creation|workflow builder/i.test(fullText)) component = 'MCP & Skills';
    else if (/403|permission denied|billing disabled/i.test(fullText)) component = 'Billing & IAM';
    else if (/refund|24\s*hr|cancellation|payment orchestration|seats/i.test(fullText)) component = 'Billing & Refunds';
    else if (/302|307|300|sso|redirect/i.test(fullText)) component = 'SSO & Auth';
    else if (/mobile|android|ios/i.test(fullText)) component = 'Mobile App';
    else if (/remove primary admin|usage dashboard|aspect ratio|feature request/i.test(fullText)) component = 'Admin & Feature Requests';
    else if (/gateway|batch|export|api timeout/i.test(fullText)) component = 'Gateway';
    else component = 'General Platform';
  }

  // Extract explicit symptoms
  const symptoms = [];
  const candidatePatterns = [
    { rx: /80%|stall|hang/i, label: 'Batch/Export stall at 80%' },
    { rx: /timeout|504|500/i, label: 'Gateway/API timeout (5xx)' },
    { rx: /cpu.*normal|memory.*normal|cpu.*idle/i, label: 'Normal CPU & memory baseline' },
    { rx: /403|permission denied|billing disabled/i, label: '403 Permission Denied / Billing Disabled' },
    { rx: /302|307|300|redirect loop/i, label: '300-Family Auth Redirect Loop' },
    { rx: /24\s*h|24\s*hour/i, label: '24-Hour Cancellation Window' },
    { rx: /payment orchestration/i, label: 'Payment Orchestration Error' },
    { rx: /increase.*seat|reduce.*seat/i, label: 'Seat Count Adjustment' },
    { rx: /model armor|security policy violation/i, label: 'Model Armor Policy Violation' },
    { rx: /mcp|oauth/i, label: 'MCP Connector OAuth Failure' },
    { rx: /skill/i, label: 'Custom Skill Discovery Failure' },
    { rx: /agent creation|workflow builder/i, label: 'Agent Creation Error' },
    { rx: /notebooklm|notebook lm|drive/i, label: 'NotebookLM Drive Unavailable' },
    { rx: /mobile|android|ios/i, label: 'Mobile Client Surface' },
    { rx: /remove primary admin/i, label: 'Remove Primary Admin Request' },
    { rx: /usage|dashboard/i, label: 'Admin Usage Telemetry Request' },
    { rx: /aspect ratio|video/i, label: 'Video Aspect Ratio Feature Request' },
    { rx: /webgpu|arm64/i, label: 'ARM64 WebGPU Compositor Freeze' }
  ];
  for (const p of candidatePatterns) {
    if (p.rx.test(fullText)) symptoms.push(p.label);
  }

  // Recent changes
  const recentChanges = [];
  if (/upgrad|deploy|last night|this morning|update/i.test(fullText)) recentChanges.push(`Recent rollout / upgrade (${detectedVersion})`);
  if (/domain alias|rename/i.test(fullText)) recentChanges.push('Domain alias / SSO configuration change');
  if (/cancel/i.test(fullText)) recentChanges.push('Recent subscription cancellation');

  // Expanded semantic concepts
  const expandedConcepts = new Set(tokenize(fullText));
  for (const bridge of SEMANTIC_BRIDGES) {
    const matchedCustomer = bridge.customerTerms.some((t) => fullText.includes(t));
    if (matchedCustomer) {
      bridge.technicalConcepts.forEach((c) => expandedConcepts.add(c));
    }
  }

  return {
    component,
    version: detectedVersion,
    environment: caseItem.environment || 'Enterprise Cloud Workspace',
    errorFamily,
    symptoms: symptoms.length ? symptoms : ['General symptom reported'],
    recentChanges: recentChanges.length ? recentChanges : ['No explicit recent change detected'],
    constraints: caseItem.constraints || [component, detectedVersion, caseItem.environment].filter(Boolean),
    expandedConcepts: Array.from(expandedConcepts)
  };
}

function scoreCandidate(signals, rawText, itemTerms, itemComponent, itemVersions, verified = true) {
  const textLower = rawText.toLowerCase();
  const matchedReasons = [];
  let score = 0;

  // Component exact alignment
  if (itemComponent && signals.component === itemComponent) {
    score += 34;
    matchedReasons.push(`Exact component match (${itemComponent})`);
  }

  // Semantic & symptom overlap
  let termHits = 0;
  const hitLabels = [];
  for (const term of itemTerms) {
    if (!term || term === 'None') continue;
    const tl = String(term).toLowerCase();
    if (tl.length < 3) continue;
    if (textLower.includes(tl) || signals.expandedConcepts.some((c) => c.length >= 4 && (c === tl || c.includes(tl) || tl.includes(c)))) {
      termHits += 1;
      if (hitLabels.length < 3) hitLabels.push(term);
    }
  }
  if (termHits > 0) {
    score += Math.min(48, termHits * 13);
    matchedReasons.push(`Symptom/root-cause semantic overlap: ${hitLabels.join(', ')}`);
  }

  // Version check & Version Drift warning
  let versionStatus = 'Compatible';
  let versionWarning = null;
  if (itemVersions && itemVersions.length > 0 && !itemVersions.includes('All')) {
    const exactVer = itemVersions.some((v) => signals.version.toLowerCase().startsWith(v.toLowerCase()));
    if (exactVer) {
      score += 18;
      matchedReasons.push(`Version aligned (${signals.version})`);
    } else {
      versionStatus = 'Version Drift';
      score -= 14;
      versionWarning = `Version Mismatch: Case runs ${signals.version}, whereas this record applies to ${itemVersions.join(', ')}. Verify compatibility before applying.`;
    }
  }

  // Resolution validity weighting (Unverified vs Confirmed Fix)
  if (!verified) {
    score -= 22;
    matchedReasons.push('Down-weighted: Unverified / closed without customer confirmation');
  }

  const confidence = Math.max(0, Math.min(98, Math.round(score)));
  return { confidence, matchedReasons, versionStatus, versionWarning };
}

/**
 * STAGE 2 & 3: Parallel Multi-Source Retrieval + Grounded Ranking & Synthesis
 */
export function runCaseIntelligence(caseItem, allCases, overrideSignals = null) {
  const extracted = extractDiagnosticSignals(caseItem);
  const signals = overrideSignals ? { ...extracted, ...overrideSignals } : extracted;
  const rawText = `${caseItem.title} ${caseItem.description} ${(caseItem.thread || []).map((m) => m.body).join(' ')}`;

  // 1. Known Engineering Bugs
  const bugs = KNOWN_BUGS.map((bug) => {
    const evalRes = scoreCandidate(signals, rawText, bug.symptoms, bug.component, bug.affectedVersions, true);
    return {
      sourceType: 'Known Bug',
      id: bug.id,
      buganizerId: bug.buganizerId || `b/${bug.id.replace('BUG-', '')}000`,
      title: bug.title,
      status: bug.status,
      severity: bug.severity,
      component: bug.component,
      affectedVersions: bug.affectedVersions,
      ownerTeam: bug.ownerTeam,
      summary: bug.summary,
      workaround: bug.workaround,
      ...evalRes
    };
  })
    .filter((b) => b.confidence >= 45)
    .sort((a, b) => b.confidence - a.confidence);

  // 2. Troubleshooting Playbooks (exclude PB-000 from normal matches unless novel fallback triggers)
  const playbooks = PLAYBOOKS.filter((pb) => pb.id !== 'PB-000')
    .map((pb) => {
      const evalRes = scoreCandidate(signals, rawText, pb.symptoms, pb.component, pb.applicableVersions, pb.verified);
      return {
        sourceType: 'Playbook',
        id: pb.id,
        title: pb.title,
        component: pb.component,
        applicableVersions: pb.applicableVersions,
        owner: pb.owner,
        verified: pb.verified,
        linkedBugId: pb.linkedBugId,
        steps: pb.steps,
        deprecatedFlagsToAvoid: pb.deprecatedFlagsToAvoid,
        ...evalRes
      };
    })
    .filter((p) => p.confidence >= 45)
    .sort((a, b) => b.confidence - a.confidence);

  // 3. Past Resolved Cases
  const pastCases = HISTORICAL_CASES.map((hc) => {
    const evalRes = scoreCandidate(signals, rawText, hc.symptoms, hc.component, [hc.version], hc.verified);
    return {
      sourceType: 'Past Resolved Case',
      id: hc.id,
      title: hc.title,
      customerOrg: hc.customerOrg,
      component: hc.component,
      version: hc.version,
      resolutionStatus: hc.resolutionStatus,
      verified: hc.verified,
      resolutionSummary: hc.resolutionSummary,
      closedAt: hc.closedAt,
      ...evalRes
    };
  })
    .filter((c) => c.confidence >= 35)
    .sort((a, b) => b.confidence - a.confidence);

  // 4. Current Open Peer Cases (exclude self)
  const activeCases = allCases
    .filter((other) => other.id !== caseItem.id)
    .map((other) => {
      const otherText = `${other.title} ${other.description}`;
      const evalRes = scoreCandidate(
        signals,
        rawText,
        [...tokenize(otherText).slice(0, 12), other.component, other.errorFamily],
        other.component,
        [other.version],
        true
      );
      return {
        sourceType: 'Active Current Case',
        id: other.id,
        title: other.title,
        customerOrg: other.customerOrg,
        status: other.status,
        severity: other.severity,
        component: other.component,
        version: other.version,
        assignedTsrId: other.assignedTsrId,
        createdAt: other.createdAt,
        ...evalRes
      };
    })
    .filter((a) => a.confidence >= 52)
    .sort((a, b) => b.confidence - a.confidence);

  // Determine Novel Issue Guardrail
  const topConfidence = Math.max(
    bugs[0]?.confidence || 0,
    playbooks[0]?.confidence || 0,
    pastCases[0]?.confidence || 0,
    activeCases[0]?.confidence || 0
  );
  const isNovelIssue = topConfidence < 50;

  let finalPlaybooks = playbooks;
  if (isNovelIssue) {
    const pb000 = PLAYBOOKS.find((p) => p.id === 'PB-000');
    finalPlaybooks = [
      {
        sourceType: 'Playbook',
        id: pb000.id,
        title: pb000.title,
        component: pb000.component,
        applicableVersions: pb000.applicableVersions,
        owner: pb000.owner,
        verified: true,
        linkedBugId: null,
        steps: pb000.steps,
        deprecatedFlagsToAvoid: [],
        confidence: 92,
        matchedReasons: ['Novel/Unindexed Symptom Fallback: Low precedent confidence across bugs & tickets; surfaced diagnostic data collection protocol without inventing a root cause.'],
        versionStatus: 'Compatible',
        versionWarning: null
      }
    ];
  }

  // Synthesized Recommended Actions (strictly grounded)
  const topBug = bugs[0] || null;
  const topPlaybook = finalPlaybooks[0] || null;
  const concurrentAlert = activeCases.length > 0
    ? {
        detected: true,
        peerCaseId: activeCases[0].id,
        message: `Concurrent Incident Signal: ${activeCases.length} active peer case(s) (${activeCases.map((a) => a.id).join(', ')}) match this pattern on ${signals.component}. Coordinate instead of investigating in isolation.`
      }
    : { detected: false, message: 'No active concurrent peer cases detected.' };

  return {
    caseId: caseItem.id,
    signals,
    topConfidence,
    isNovelIssue,
    concurrentAlert,
    results: {
      bugs,
      playbooks: finalPlaybooks,
      pastCases,
      activeCases
    },
    synthesis: {
      headline: isNovelIssue
        ? `Novel Symptom Profile (${signals.version}): No verified precedent match. Collect diagnostic bundle before hypothesizing.`
        : topBug
          ? `High-confidence match to ${topBug.id} (${topBug.title}) with verified playbook ${topPlaybook?.id || 'N/A'}.`
          : `Matched verified playbook ${topPlaybook?.id || 'PB-701'} for ${signals.component}.`,
      recommendedSteps: topPlaybook ? topPlaybook.steps : [],
      quickResolution: isNovelIssue
        ? `Collect diagnostic bundle (OS/Arch, build hash, HAR trace) per ${topPlaybook?.id || 'PB-000'} without inventing a root cause.`
        : topBug?.workaround || (topPlaybook?.steps?.[0] || 'Follow the matched playbook steps.'),
      safeClientReply: redactLeaks(
        isNovelIssue
          ? `Hi ${caseItem.customerName},\n\nThank you for reporting this behavior on ${signals.version} (${signals.environment}). Because this is a brand-new symptom profile with no confirmed match in our known issues yet, please share your OS/build hash, console/HAR trace, and minimal reproduction steps so our engineers can investigate accurately.`
          : `Hi ${caseItem.customerName},\n\nThank you for the details on your ${signals.component} (${signals.version}) environment.\n\nRecommended Next Steps:\n${(topPlaybook?.steps || [])
              .filter((s) => !/internal|do not|finance manual settlement/i.test(s))
              .slice(0, 3)
              .map((s, i) => `${i + 1}. ${s}`)
              .join('\n') || topBug?.workaround || 'We are reviewing your case.'}\n\nPlease let me know once you test this, or we can walk through it live.`
      ),
      groundingCitations: [
        ...(topBug ? [topBug.buganizerId || topBug.id] : []),
        ...(topPlaybook ? [topPlaybook.id] : []),
        ...activeCases.slice(0, 1).map((a) => a.id),
        ...pastCases.filter((p) => p.verified).slice(0, 1).map((p) => p.id)
      ],
      internalTriageNote: `[INTERNAL TRIAGE NOTE — DO NOT SHARE WITH CLIENT]\nCase: ${caseItem.id} | Component: ${signals.component} (${signals.version})\nBuganizer: ${topBug ? `${topBug.buganizerId || topBug.id} (${topBug.id}) — ${topBug.status}` : 'None'}\nPlaybook: ${topPlaybook ? `${topPlaybook.id} — ${topPlaybook.title}` : 'None'}\nPeer Active: ${activeCases.length ? activeCases.map((a) => a.id).join(', ') : 'None'}\nAction: ${topBug?.workaround || topPlaybook?.steps?.[0] || 'Collect diagnostics'}`
    }
  };
}

/**
 * Cross-team Emerging Concurrent Clusters for Team Lead Ops Center
 */
export function detectIncidentClusters(cases) {
  const byComponentVersion = {};
  for (const c of cases) {
    if (c.status.startsWith('Closed') || c.category === 'Feature Requests') continue;
    const key = `${c.component}::${c.version}`;
    if (!byComponentVersion[key]) {
      byComponentVersion[key] = {
        key,
        component: c.component,
        version: c.version,
        cases: []
      };
    }
    byComponentVersion[key].cases.push({
      id: c.id,
      title: c.title,
      customerOrg: c.customerOrg,
      severity: c.severity,
      assignedTsrId: c.assignedTsrId
    });
  }

  return Object.values(byComponentVersion)
    .filter((grp) => grp.cases.length >= 2)
    .map((grp) => {
      const bug = KNOWN_BUGS.find((b) => b.component === grp.component && b.affectedVersions.includes(grp.version));
      return {
        ...grp,
        linkedBugId: bug ? bug.id : null,
        linkedBugStatus: bug ? bug.status : 'Unlinked - Needs Triage',
        impactedOrgs: Array.from(new Set(grp.cases.map((x) => x.customerOrg))).length
      };
    });
}
