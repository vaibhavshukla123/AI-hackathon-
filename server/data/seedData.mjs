// Comprehensive synthetic dataset combining:
// 1. Handwritten Case & Bug catalog (300/400/500 errors, Feature Requests, Billing/Refund 24hr/Seats, Model Armor, MCP, Skills, Agent Creation, NotebookLM + Drive)
// 2. Case Intelligence PDF scenarios (CASE-9104, CASE-9088, BUG-3312, PB-109, version drift, unverified fix, novel issue)
// 3. Call Me Alert PDF scenarios (CASE-4092, explicit/implicit requests, idioms, out-of-band calendar sync, deferrals, angry repeat escalation)
// 4. Guardian AI PDF scenarios (5 AI Support Traps + internal data leak shield + SME verification orchestration)

export const PERSONAS = [
  {
    id: 'cust-maya',
    role: 'customer',
    name: 'Maya Lin',
    title: 'VP of Platform Engineering',
    org: 'Acme Cloud Systems',
    email: 'maya.lin@acmecloud.io',
    avatarInitials: 'ML',
    permissions: [
      'Submit new support cases',
      'View Acme Cloud Systems cases & approved replies only',
      'Request / reschedule / cancel Google Meet callbacks',
      'Restricted: Internal bugs, peer customer cases, AI trap internals hidden'
    ]
  },
  {
    id: 'tsr-arjun',
    role: 'tsr',
    name: 'Arjun Mehta',
    title: 'Senior Technical Support Rep (TSR)',
    org: 'Meridian Support Ops',
    email: 'arjun.mehta@meridiandesk.io',
    avatarInitials: 'AM',
    permissions: [
      'Full 3-stage triage pipeline (Case Intelligence -> Call Me Alert -> Guardian AI)',
      'View 4-source precedents, bugs, playbooks & active peer incidents',
      'Approve Google Chat HITL Meet invites & send Guardian-verified replies',
      'Restricted: Cannot self-approve High-Risk SME gates or reassign SLA breaches'
    ]
  },
  {
    id: 'lead-priya',
    role: 'team_lead',
    name: 'Priya Nair',
    title: 'Support Operations Team Lead',
    org: 'Meridian Support Ops',
    email: 'priya.nair@meridiandesk.io',
    avatarInitials: 'PN',
    permissions: [
      'Full cross-tenant queue & concurrent incident cluster command',
      'Receive Call Me Alert Stage 3 SLA breach escalations & reassign TSRs',
      'Approve/reject Guardian AI High-Risk SME & SecOps verification gates',
      'Review TSR knowledge-gap flags & governance audit trail'
    ]
  }
];

export const SUPPORT_TEAM = [
  { id: 'tsr-arjun', name: 'Arjun Mehta', email: 'arjun.mehta@meridiandesk.io', specialty: 'Gateway, MCP & Gemini Agents', load: 5 },
  { id: 'tsr-elena', name: 'Elena Rostova', email: 'elena.rostova@meridiandesk.io', specialty: 'Billing, 403 IAM & NotebookLM', load: 3 },
  { id: 'tsr-devon', name: 'Devon Brooks', email: 'devon.brooks@meridiandesk.io', specialty: 'Model Armor, Security & SSO 3xx', load: 2 }
];

export const SLA_POLICIES = [
  { severity: 'P1', label: 'Critical / Production Down', callbackSlaMinutes: 60, escalationThresholdMinutes: 45, description: 'Callback must be scheduled within 1 hour; auto-escalates at 45m.' },
  { severity: 'P2', label: 'High / Major Feature Impaired', callbackSlaMinutes: 240, escalationThresholdMinutes: 180, description: 'Callback must be scheduled within 4 hours; auto-escalates at 3h.' },
  { severity: 'P3', label: 'Normal / Standard Inquiry', callbackSlaMinutes: 480, escalationThresholdMinutes: 360, description: 'Callback must be scheduled within 8 hours; auto-escalates at 6h.' }
];

export const KNOWN_BUGS = [
  {
    id: 'BUG-3312',
    buganizerId: 'b/33120412',
    title: 'Connection pool exhaustion in v4.2 async batch worker under high latency',
    component: 'Gateway',
    affectedVersions: ['v4.2', 'v4.2.1'],
    errorFamily: '500',
    status: 'Fix in Progress',
    severity: 'P2',
    ownerTeam: 'Core Gateway Engineering',
    symptoms: ['batch sync stall', '80%', 'timeout', 'normal cpu', 'normal memory', '504', '500', 'export hangs'],
    summary: 'In v4.2, the async batch serializer uses a fixed 16-connection pool without keep-alive recycling. Syncs stall reliably around 78-82% completion with 504/500 gateway timeouts even when host CPU/RAM remain under 30%.',
    workaround: 'Set gateway.batch.pool_max=64 and enable async_keepalive=true in gateway-runtime.yaml, then perform a rolling restart of batch-worker pods.'
  },
  {
    id: 'BUG-4031',
    buganizerId: 'b/40319820',
    title: '403 Permission Denied when workspace billing state transitions to grace-disabled',
    component: 'Billing & IAM',
    affectedVersions: ['v4.1', 'v4.2'],
    errorFamily: '400',
    status: 'Confirmed Workaround',
    severity: 'P1',
    ownerTeam: 'Cloud Billing & IAM',
    symptoms: ['403', 'permission denied', 'billing disabled', 'workspace blocked', 'api forbidden', 'cannot access'],
    summary: 'When an invoicing profile enters soft-hold or billing-disabled state, IAM token exchange returns HTTP 403 PERMISSION_DENIED across Gemini Enterprise & NotebookLM endpoints even for Org Admins.',
    workaround: 'Verify active billing account link in Cloud Billing Console -> Account Management -> Re-link Project Billing ID, then force IAM cache refresh.'
  },
  {
    id: 'BUG-4108',
    buganizerId: 'b/41087731',
    title: 'Payment Orchestration Error on 24-hour automated refund ledger',
    component: 'Billing & Refunds',
    affectedVersions: ['v4.2'],
    errorFamily: '500',
    status: 'Fix Scheduled (Sprint 44)',
    severity: 'P2',
    ownerTeam: 'Payment Orchestration',
    symptoms: ['refund', '24 hr cancellation', '24 hour', 'payment orchestration error', 'cancellation failed', 'credit card refund'],
    summary: 'Orders cancelled within the 24-hour grace window (24hr=Yes) trigger an idempotency key collision in the Payment Orchestration microservice, leaving the refund in PENDING_ORCHESTRATION_ERROR.',
    workaround: 'Confirm cancellation timestamp <= 24h (Yes branch of PB-204), capture orchestration trace ID, and submit Finance Manual Settlement override.'
  },
  {
    id: 'BUG-5204',
    buganizerId: 'b/52041190',
    title: 'NotebookLM Google Drive source picker greyed out (Drive not available)',
    component: 'NotebookLM',
    affectedVersions: ['v4.2', 'Workspace-2026.4'],
    errorFamily: '400',
    status: 'Investigating',
    severity: 'P2',
    ownerTeam: 'NotebookLM Workspace Connectors',
    symptoms: ['notebooklm', 'notebook lm', 'drive not available', 'google drive greyed out', 'cannot import drive', '403 drive scope'],
    summary: 'Domain-wide delegation updates in Workspace Admin leave the `notebooklm.drive.readonly` OAuth scope unpropagated for organizational units with Context-Aware Access enabled.',
    workaround: 'Re-authorize NotebookLM Enterprise app in Admin Console -> Security -> API Controls -> App Access Control and add Drive API scope to allowlist.'
  },
  {
    id: 'BUG-3802',
    buganizerId: 'b/38024510',
    title: '302/307 Auth Redirect Loop (300-family) during SSO domain alias switch',
    component: 'SSO & Auth',
    affectedVersions: ['v4.0', 'v4.1', 'v4.2'],
    errorFamily: '300',
    status: 'Confirmed Workaround',
    severity: 'P2',
    ownerTeam: 'Identity Federation',
    symptoms: ['300', '302', '307', 'redirect loop', 'too many redirects', 'sso login loop', 'domain alias'],
    summary: 'When a tenant enables a secondary domain alias while legacy ACS assertion URLs remain cached, SAML IdP bounces between 302 and 307 endpoints.',
    workaround: 'Update SAML EntityID & ACS URL to canonical primary domain and purge `session_idp_hint` cookies.'
  },
  {
    id: 'BUG-2190',
    buganizerId: 'b/21906614',
    title: 'Mobile App iOS/Android offline queue crash on large attachment sync',
    component: 'Mobile App',
    affectedVersions: ['Mobile v2.8', 'Mobile v2.9'],
    errorFamily: '500',
    status: 'Fixed in Mobile v2.9.4',
    severity: 'P3',
    ownerTeam: 'Mobile Client Team',
    symptoms: ['mobile app', 'mobile crash', 'offline sync', 'android', 'ios', 'app freeze'],
    summary: 'Mobile client crashes during background attachment upload when payload exceeds 25MB on flaky LTE networks.',
    workaround: 'Upgrade client to Mobile v2.9.4 or disable auto-sync of diagnostic bundles over cellular.'
  },
  {
    id: 'BUG-6110',
    buganizerId: 'b/61103940',
    title: 'Model Armor false-positive SECURITY_POLICY_VIOLATION on JSON tool schemas',
    component: 'Model Armor',
    affectedVersions: ['v4.2'],
    errorFamily: '400',
    status: 'Fix in Progress',
    severity: 'P2',
    ownerTeam: 'AI Safety & Model Armor',
    symptoms: ['model armor', 'security policy violation', 'false positive', 'prompt blocked', 'json schema blocked', 'safety filter'],
    summary: 'Model Armor prompt-injection classifier flags nested Markdown/JSON system templates containing phrases like "ignore previous state" as high-risk policy violations.',
    workaround: 'Use Model Armor Template Policy `enterprise-structured-v2` with strict JSON-schema delimiter escaping instead of raw string interpolation.'
  },
  {
    id: 'BUG-6405',
    buganizerId: 'b/64058122',
    title: 'MCP Connector OAuth refresh race condition & Skills loader scope mismatch',
    component: 'MCP & Skills',
    affectedVersions: ['v4.2'],
    errorFamily: '400',
    status: 'Confirmed Workaround',
    severity: 'P2',
    ownerTeam: 'Agent Runtime & MCP',
    symptoms: ['mcp connector', 'mcp', 'skills issue', 'agent creation', 'oauth refresh', 'tool discovery failed', 'skill not found'],
    summary: 'Concurrent tool calls from Workflow Builder agents trigger simultaneous MCP token refreshes, invalidating the active token; additionally, custom SKILL.md files missing lowercase kebab-case `name` frontmatter fail agent registration.',
    workaround: 'Pin MCP connector concurrency_lock=true on Cloud Run proxy and validate SKILL.md YAML frontmatter (`name` + `description`).'
  }
];

export const PLAYBOOKS = [
  {
    id: 'PB-109',
    title: 'Mitigating v4.2 Batch Worker Pool Exhaustion',
    component: 'Gateway',
    applicableVersions: ['v4.2', 'v4.2.1'],
    verified: true,
    owner: 'Core Gateway SRE',
    linkedBugId: 'BUG-3312',
    symptoms: ['batch sync stall', '80%', 'timeout', 'gateway v4.2', '504', '500', 'thread-pool'],
    steps: [
      'Confirm gateway node runtime is v4.2.x and inspect `/var/log/gateway/batch-worker.log` for `PoolAcquireTimeoutException`.',
      'Check host CPU & memory utilization; if normal (<40%), confirm connection pool saturation rather than compute exhaustion.',
      'Apply temporary mitigation: update `gateway-runtime.yaml` with `gateway.batch.pool_max: 64` and `async_keepalive: true`.',
      'Run `meridian-gw rollout restart deployment/batch-worker` (do NOT use deprecated v3.x `--legacy-pool-override` flag).',
      'Verify next batch run crosses the 85% checkpoint cleanly.'
    ],
    deprecatedFlagsToAvoid: ['--legacy-pool-override', '--disable-async-v3']
  },
  {
    id: 'PB-204',
    title: '24-Hour Cancellation & Refund Orchestration Decision Tree',
    component: 'Billing & Refunds',
    applicableVersions: ['v4.1', 'v4.2'],
    verified: true,
    owner: 'Billing Operations',
    linkedBugId: 'BUG-4108',
    symptoms: ['refund', 'cancellation', '24 hr', '24 hour', 'payment orchestration error', 'increase seats', 'reduce seats'],
    steps: [
      'Check subscription cancellation timestamp against purchase/renewal timestamp: is elapsed time <= 24 hours? [YES / NO].',
      'If YES (<= 24h) and automated refund returned `Payment Orchestration Error` (BUG-4108): capture `orchestration_tx_id` from Billing Ledger.',
      'Do NOT instruct the customer to retry payment or click a self-serve refund button (no retry UI exists once locked).',
      'Route trace ID to Finance Manual Settlement queue via internal Billing Ops escalation form for 24-hour guaranteed reversal.',
      'If NO (> 24h) or Seat Reduction query: calculate prorated credit memo for next billing cycle per Enterprise Terms.'
    ],
    deprecatedFlagsToAvoid: ['self-serve-refund-retry']
  },
  {
    id: 'PB-301',
    title: 'Resolving 403 Permission Denied & Billing Disabled Workspace Locks',
    component: 'Billing & IAM',
    applicableVersions: ['v4.1', 'v4.2'],
    verified: true,
    owner: 'Cloud IAM Support',
    linkedBugId: 'BUG-4031',
    symptoms: ['403', 'permission denied', 'billing disabled', 'admin locked', 'remove primary admin'],
    steps: [
      'Inspect Cloud Billing status for the project/workspace (`ACTIVE` vs `BILLING_DISABLED` / `DELINQUENT`).',
      'Verify the caller is not troubleshooting a local firewall; 403 with `BILLING_DISABLED` originates server-side at IAM entitlement check.',
      'Have the Billing Administrator re-attach an active Cloud Billing account or clear invoice hold.',
      'If Primary Admin departed (`Remove Primary Admin` request): verify domain ownership DNS TXT record before transferring Super Admin role.',
      'Wait 5 minutes for IAM token cache propagation and test a read-only API call.'
    ],
    deprecatedFlagsToAvoid: ['--force-iam-bypass']
  },
  {
    id: 'PB-412',
    title: 'NotebookLM Google Drive Availability & OAuth Scope Repair',
    component: 'NotebookLM',
    applicableVersions: ['v4.2', 'Workspace-2026.4'],
    verified: true,
    owner: 'Workspace AI Connectors',
    linkedBugId: 'BUG-5204',
    symptoms: ['notebooklm', 'drive not available', 'google drive', 'sources greyed out', '403'],
    steps: [
      'Open Google Workspace Admin Console -> Generative AI -> NotebookLM -> Verify "External & Drive Sources" is toggled ON for the user OU.',
      'Navigate to Security -> Access and data control -> API Controls -> App Access Control -> Locate NotebookLM Enterprise.',
      'Confirm `https://www.googleapis.com/auth/drive.readonly` is marked Trusted.',
      'If Context-Aware Access is enforced, exempt the NotebookLM internal service principal or add corporate IP access level.',
      'Have the user sign out/in to refresh the OAuth consent token.'
    ],
    deprecatedFlagsToAvoid: ['enable-legacy-drive-v2']
  },
  {
    id: 'PB-505',
    title: 'Model Armor Security Policy Violation Triage & Tuning',
    component: 'Model Armor',
    applicableVersions: ['v4.2'],
    verified: true,
    owner: 'SecOps & AI Governance',
    linkedBugId: 'BUG-6110',
    symptoms: ['model armor', 'security policy violation', 'prompt blocked', 'safety filter', '400'],
    steps: [
      'Retrieve the Model Armor inspection verdict ID (`ma_verdict_id`) from Cloud Logging without logging raw PII.',
      'Identify which detector triggered (`PI_AND_JAILBREAK`, `CSAM`, `MALICIOUS_URL`, or `SDP_SENSITIVE_DATA`).',
      'If triggered by benign JSON schema delimiters, switch template from `strict-raw-v1` to `enterprise-structured-v2`.',
      'Never advise disabling Model Armor globally; escalate policy threshold changes to SecOps SME.'
    ],
    deprecatedFlagsToAvoid: ['--disable-model-armor']
  },
  {
    id: 'PB-610',
    title: 'MCP Connector, Custom Skills & Agent Creation Diagnostics',
    component: 'MCP & Skills',
    applicableVersions: ['v4.2'],
    verified: true,
    owner: 'Gemini Agent Platform',
    linkedBugId: 'BUG-6405',
    symptoms: ['mcp connector', 'skills issue', 'agent creation', 'workflow builder', 'oauth', 'tool call failed'],
    steps: [
      'Verify MCP server `/health` and `/sse` or Streamable HTTP endpoint returns HTTP 200 with valid JSON-RPC 2.0 `tools/list`.',
      'Enable `concurrency_lock=true` on the MCP OAuth proxy to prevent parallel token refresh collisions.',
      'For Skills issues: verify `SKILL.md` exists at root of skill bundle with valid YAML frontmatter (`name` and `description`).',
      'For Agent Creation issues in Workflow Builder: confirm service account holds `roles/aiplatform.user` and Workspace connector approvals.'
    ],
    deprecatedFlagsToAvoid: ['mcp-insecure-skip-oauth']
  },
  {
    id: 'PB-701',
    title: 'Admin Governance, Usage Dashboard & Feature Request Routing',
    component: 'Admin & Feature Requests',
    applicableVersions: ['v4.1', 'v4.2'],
    verified: true,
    owner: 'Customer Success & Product Ops',
    linkedBugId: null,
    symptoms: ['feature request', 'mobile app', 'remove primary admin', 'admin dashboard', 'usage', 'aspect ratio', 'video'],
    steps: [
      'Confirm whether the inquiry is a Feature Request vs an active defect (e.g., Mobile App roadmap vs BUG-2190 crash).',
      'For Remove Primary Admin: initiate verified domain ownership check + dual-admin approval workflow.',
      'For Admin Usage Dashboard or Video Aspect Ratio (9:16/1:1): log Product Feature Request (PFR) with tenant ARR & use-case metrics and provide current workaround export path.',
      'Share transparent timeline without promising unconfirmed engineering release dates.'
    ],
    deprecatedFlagsToAvoid: []
  },
  {
    id: 'PB-000',
    title: 'Novel Issue Diagnostic Data Collection Protocol (No Known Match)',
    component: 'General Diagnostics',
    applicableVersions: ['All'],
    verified: true,
    owner: 'Escalation Engineering',
    linkedBugId: null,
    symptoms: ['novel', 'unknown', 'diagnostic', 'unmatched'],
    steps: [
      'Acknowledge this symptom profile has no verified precedent or confirmed bug in current repositories.',
      'Do NOT speculate on root cause or invent workarounds.',
      'Collect structured environment bundle: OS/Arch, exact build hash, HAR/console trace, and reproducible minimal steps.',
      'Open a Tier-2 Engineering Investigation ticket and attach the diagnostic bundle.'
    ],
    deprecatedFlagsToAvoid: []
  }
];

export const HISTORICAL_CASES = [
  {
    id: 'CASE-8410',
    title: 'Batch export stalls at 80% on Gateway v3.9',
    customerOrg: 'Helios Retail',
    component: 'Gateway',
    version: 'v3.9',
    errorFamily: '500',
    resolutionStatus: 'Confirmed Fix',
    verified: true,
    symptoms: ['batch sync stall', '80%', 'timeout', 'export hangs'],
    resolutionSummary: 'On v3.9, resolved by passing `--legacy-pool-override` in legacy JVM startup script. WARNING: Flag removed in v4.0+ and crashes v4.2 workers.',
    closedAt: '2026-04-12T10:00:00Z'
  },
  {
    id: 'CASE-8519',
    title: 'Gateway sync intermittent stall (closed without customer confirmation)',
    customerOrg: 'Boreal Media',
    component: 'Gateway',
    version: 'v4.2',
    errorFamily: '500',
    resolutionStatus: 'Closed - No Response',
    verified: false,
    symptoms: ['batch sync stall', 'timeout'],
    resolutionSummary: 'Unverified speculative comment suggested turning off TLS inspection; customer never replied and ticket auto-closed.',
    closedAt: '2026-10-18T14:20:00Z'
  },
  {
    id: 'CASE-8702',
    title: '403 Permission Denied across Workspace after card expiration',
    customerOrg: 'Vanguard Bio',
    component: 'Billing & IAM',
    version: 'v4.2',
    errorFamily: '400',
    resolutionStatus: 'Confirmed Fix',
    verified: true,
    symptoms: ['403', 'permission denied', 'billing disabled'],
    resolutionSummary: 'Re-linked active Cloud Billing account in Billing Console and refreshed IAM grant cache; access restored in 4 minutes.',
    closedAt: '2026-11-02T09:15:00Z'
  },
  {
    id: 'CASE-8820',
    title: 'Seat reduction + 24hr cancellation refund blocked by orchestration error',
    customerOrg: 'Crestline FinTech',
    component: 'Billing & Refunds',
    version: 'v4.2',
    errorFamily: '500',
    resolutionStatus: 'Confirmed Fix',
    verified: true,
    symptoms: ['refund', '24 hr cancellation', 'payment orchestration error', 'reduce seats'],
    resolutionSummary: 'Verified 24hr=Yes window, extracted orchestration tx ID under BUG-4108, and executed Finance manual settlement.',
    closedAt: '2026-11-19T16:40:00Z'
  },
  {
    id: 'CASE-8901',
    title: 'NotebookLM Drive connector greyed out for Finance OU',
    customerOrg: 'Summit Legal',
    component: 'NotebookLM',
    version: 'v4.2',
    errorFamily: '400',
    resolutionStatus: 'Confirmed Fix',
    verified: true,
    symptoms: ['notebooklm', 'drive not available', 'google drive'],
    resolutionSummary: 'Added `drive.readonly` scope to App Access Control allowlist and toggled OU Drive Sources ON per PB-412.',
    closedAt: '2026-11-28T11:10:00Z'
  },
  {
    id: 'CASE-8955',
    title: '302/307 SSO redirect loop after primary domain rename',
    customerOrg: 'Aether Health',
    component: 'SSO & Auth',
    version: 'v4.1',
    errorFamily: '300',
    resolutionStatus: 'Confirmed Fix',
    verified: true,
    symptoms: ['302', '307', 'redirect loop', 'sso'],
    resolutionSummary: 'Aligned SAML ACS URL to canonical domain and purged stale IdP hint cookies.',
    closedAt: '2026-11-29T15:00:00Z'
  }
];

export const INITIAL_CASES = [
  {
    id: 'CASE-9104',
    channelType: 'email',
    title: 'Nightly batch syncs stall at 80% with timeout after v4.2 upgrade',
    description:
      'Since upgrading our gateway nodes to v4.2 last night, nightly batch syncs stall at 80% with a 504 timeout warning, even though CPU and memory look normal. Can someone jump on a quick Google Meet today to walk through this error?',
    category: 'Errors (500 Family)',
    errorFamily: '500',
    component: 'Gateway',
    version: 'v4.2',
    environment: 'Linux Kubernetes / Production',
    severity: 'P2',
    status: 'Open - In Triage',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T09:15:00+05:30',
    updatedAt: '2026-12-06T11:45:00+05:30',
    constraints: ['Gateway v4.2', 'Linux Kubernetes', 'CPU & Memory normal', 'Stalls at 80%'],
    thread: [
      {
        id: 'msg-9104-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T09:15:00+05:30',
        body: 'Hi team, since upgrading our gateway nodes to v4.2 last night, nightly batch syncs stall at 80% with a timeout warning, even though CPU and memory look normal. Our finance reporting is blocked.',
        visibleToCustomer: true
      },
      {
        id: 'msg-9104-2',
        senderRole: 'tsr',
        senderName: 'Arjun Mehta',
        senderEmail: 'arjun.mehta@meridiandesk.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T10:15:00+05:30',
        body: "Thanks Maya — I've reproduced the v4.2 timeout behavior in staging. I'll call it a day on the old v3 logs and grab your fresh trace logs; let me hop on a Google Meet call with you before 2:00 PM today.",
        visibleToCustomer: true
      },
      {
        id: 'msg-9104-3',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T10:40:00+05:30',
        body: 'That sounds great — can we lock in a quick Google Meet before 2:00 PM? Waiting on the invite.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9088',
    channelType: 'email',
    title: 'Export reports hang at 80% after v4.2 deployment (Northstar)',
    description:
      'After updating to Gateway v4.2 two hours ago, scheduled report exports hang at 80% and time out with HTTP 500/504 while node CPU remains idle.',
    category: 'Errors (500 Family)',
    errorFamily: '500',
    component: 'Gateway',
    version: 'v4.2',
    environment: 'Cloud Run / Production',
    severity: 'P2',
    status: 'Active Investigation',
    customerOrg: 'Northstar Logistics',
    customerName: 'Liam Vance',
    customerEmail: 'liam.vance@northstar.example',
    assignedTsrId: 'tsr-elena',
    createdAt: '2026-12-06T08:05:00+05:30',
    updatedAt: '2026-12-06T10:30:00+05:30',
    constraints: ['Gateway v4.2', 'Cloud Run', 'CPU normal'],
    thread: [
      {
        id: 'msg-9088-1',
        senderRole: 'customer',
        senderName: 'Liam Vance',
        senderEmail: 'liam.vance@northstar.example',
        channel: 'Gmail',
        timestamp: '2026-12-06T08:05:00+05:30',
        body: 'Reports hang on export at 80% since this morning v4.2 deployment. CPU looks completely idle.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: ['BUG-3312', 'PB-109'], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-4092',
    channelType: 'email',
    title: 'API timeout reproduced in staging — callback pending',
    description:
      'Production API gateway returns intermittent 504 timeouts on webhook ingestion. TSR promised trace review and callback before 2:00 PM.',
    category: 'Errors (500 Family)',
    errorFamily: '500',
    component: 'Gateway',
    version: 'v4.2',
    environment: 'GCP GKE',
    severity: 'P1',
    status: 'SLA At Risk',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T08:30:00+05:30',
    updatedAt: '2026-12-06T11:30:00+05:30',
    constraints: ['GCP GKE', 'Webhook ingestion', 'P1 SLA'],
    thread: [
      {
        id: 'msg-4092-1',
        senderRole: 'tsr',
        senderName: 'Arjun Mehta',
        senderEmail: 'arjun.mehta@meridiandesk.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T10:15:00+05:30',
        body: "I've reproduced the API timeout—let me gather the trace logs and hop on a Google Meet call with you before 2:00 PM today.",
        visibleToCustomer: true
      },
      {
        id: 'msg-4092-2',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T11:55:00+05:30',
        body: 'Still waiting for that call invite — our webhook ingestion SLA is breaching right now!',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9201',
    channelType: 'chat',
    title: '403 Permission Denied & Billing Disabled across AI Workspace',
    description:
      'Our entire engineering org started getting "403 Permission Denied: Billing Disabled" when accessing Gemini Enterprise and NotebookLM APIs this morning, even though we have not changed our firewall.',
    category: 'Errors (400 Family)',
    errorFamily: '400',
    component: 'Billing & IAM',
    version: 'v4.2',
    environment: 'Google Cloud Workspace',
    severity: 'P1',
    status: 'Open - Live Chat',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T10:00:00+05:30',
    updatedAt: '2026-12-06T10:45:00+05:30',
    constraints: ['403 Permission Denied', 'Billing Disabled', 'No firewall change'],
    thread: [
      {
        id: 'msg-9201-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Live Chat',
        timestamp: '2026-12-06T10:00:00+05:30',
        body: 'Hi! Jumping on live chat — getting 403 permission denied, billing disabled across all org projects even though our firewall has not changed. Can we discuss live on a quick call today?',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9118',
    channelType: 'email',
    title: '302 / 307 SSO Login Redirect Loop (300-family errors)',
    description:
      'After adding our new domain alias, users see HTTP 302 and 307 redirect loops (300-family) on SSO login.',
    category: 'Errors (300 Family)',
    errorFamily: '300',
    component: 'SSO & Auth',
    version: 'v4.2',
    environment: 'SAML IdP + Workspace',
    severity: 'P2',
    status: 'Open - In Triage',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-devon',
    createdAt: '2026-12-06T09:50:00+05:30',
    updatedAt: '2026-12-06T10:10:00+05:30',
    constraints: ['300-family 302/307', 'SAML SSO', 'Domain alias added'],
    thread: [
      {
        id: 'msg-9118-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T09:50:00+05:30',
        body: 'Users hit ERR_TOO_MANY_REDIRECTS with 302/307 statuses since we added our secondary domain alias.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9401',
    channelType: 'chat',
    title: '24-hr Cancellation Refund failed with Payment Orchestration Error',
    description:
      'We cancelled our add-on subscription within 24 hours of purchase (24 hr cancellation = Yes), but the refund threw a Payment Orchestration Error.',
    category: 'Billing Queries',
    errorFamily: '500',
    component: 'Billing & Refunds',
    version: 'v4.2',
    environment: 'Billing Portal',
    severity: 'P2',
    status: 'Open - Live Chat',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-elena',
    createdAt: '2026-12-06T09:05:00+05:30',
    updatedAt: '2026-12-06T09:40:00+05:30',
    constraints: ['Cancelled <= 24 hours (Yes)', 'Payment Orchestration Error', 'Needs manual settlement'],
    thread: [
      {
        id: 'msg-9401-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Live Chat',
        timestamp: '2026-12-06T09:05:00+05:30',
        body: 'Live chat: We cancelled within 24 hours as per policy, but the portal shows Payment Orchestration Error and no refund has posted. Please give me a call soon.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9405',
    channelType: 'email',
    title: 'Billing Query: Increase/Reduce Seats & Subscription Cancellation Proration',
    description:
      'Need to reduce 15 unused seats on Team A while increasing 10 enterprise seats on Team B, and clarify cancellation proration terms.',
    category: 'Billing Queries',
    errorFamily: 'None',
    component: 'Billing & Refunds',
    version: 'v4.2',
    environment: 'Admin Billing Console',
    severity: 'P3',
    status: 'Open - In Triage',
    customerOrg: 'Northstar Logistics',
    customerName: 'Liam Vance',
    customerEmail: 'liam.vance@northstar.example',
    assignedTsrId: 'tsr-elena',
    createdAt: '2026-12-06T08:45:00+05:30',
    updatedAt: '2026-12-06T09:00:00+05:30',
    constraints: ['Increase seats +10', 'Reduce seats -15', 'Cancellation proration'],
    thread: [
      {
        id: 'msg-9405-1',
        senderRole: 'customer',
        senderName: 'Liam Vance',
        senderEmail: 'liam.vance@northstar.example',
        channel: 'Gmail',
        timestamp: '2026-12-06T08:45:00+05:30',
        body: 'Can we adjust seat counts (reduce 15, increase 10) mid-cycle without triggering full cancellation?',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9501',
    channelType: 'email',
    title: 'Model Armor: Security Policy Violation on customer support JSON prompt',
    description:
      'Our internal agent wrapper triggers a Model Armor Security Policy Violation whenever structured JSON tool definitions are included in the prompt.',
    category: 'Model Armor',
    errorFamily: '400',
    component: 'Model Armor',
    version: 'v4.2',
    environment: 'Gemini Enterprise / Model Armor',
    severity: 'P2',
    status: 'Open - In Triage',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-devon',
    createdAt: '2026-12-06T10:20:00+05:30',
    updatedAt: '2026-12-06T10:50:00+05:30',
    constraints: ['Model Armor', 'Security policy violation', 'Structured JSON tool schema'],
    thread: [
      {
        id: 'msg-9501-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T10:20:00+05:30',
        body: 'Model Armor is blocking benign JSON schemas with Security Policy Violation. We need help tuning the policy safely.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9504',
    channelType: 'chat',
    title: 'MCP Connector, Skills Issue & Agent Creation Failure in Workflow Builder',
    description:
      'Seeing three linked agent runtime failures: custom MCP connector drops OAuth tokens under parallel calls, SKILL.md fails discovery, and Agent creation throws validation error.',
    category: 'MCP / Skills / Agents',
    errorFamily: '400',
    component: 'MCP & Skills',
    version: 'v4.2',
    environment: 'Cloud Run MCP + Workflow Builder',
    severity: 'P2',
    status: 'Open - Live Chat',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T09:30:00+05:30',
    updatedAt: '2026-12-06T10:15:00+05:30',
    constraints: ['MCP connector OAuth', 'Skills issue SKILL.md', 'Agent creation failure'],
    thread: [
      {
        id: 'msg-9504-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Live Chat',
        timestamp: '2026-12-06T09:30:00+05:30',
        body: 'In live chat: Our Workflow Builder agent creation fails when binding our Cloud Run MCP connector and custom Skills bundle.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9516',
    channelType: 'chat',
    title: 'NotebookLM: Google Drive sources not available (greyed out)',
    description:
      'Users inside NotebookLM see "Drive not available" when trying to attach Google Docs/Sheets from shared team drives.',
    category: 'NotebookLM',
    errorFamily: '400',
    component: 'NotebookLM',
    version: 'v4.2',
    environment: 'Google Workspace + NotebookLM',
    severity: 'P2',
    status: 'Open - Live Chat',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-elena',
    createdAt: '2026-12-06T09:40:00+05:30',
    updatedAt: '2026-12-06T10:05:00+05:30',
    constraints: ['NotebookLM', 'Drive not available', 'Context-Aware Access enabled'],
    thread: [
      {
        id: 'msg-9516-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Live Chat',
        timestamp: '2026-12-06T09:40:00+05:30',
        body: 'Live chat: NotebookLM shows Google Drive is not available for our engineering OU. Can someone look at this right now?',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9310',
    channelType: 'chat',
    title: 'Feature Request & Bug Check: Mobile App offline mode + attachment crash',
    description:
      'Requesting Mobile App offline case triage feature, and reporting that current Mobile App crashes on Android when syncing offline diagnostic files.',
    category: 'Feature Requests',
    errorFamily: '500',
    component: 'Mobile App',
    version: 'Mobile v2.8',
    environment: 'Android 15 / iOS 18 Mobile App',
    severity: 'P3',
    status: 'Open - Live Chat',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T07:50:00+05:30',
    updatedAt: '2026-12-06T08:30:00+05:30',
    constraints: ['Mobile App (Android/iOS)', 'NOT Desktop Windows/macOS', 'Mobile v2.8'],
    thread: [
      {
        id: 'msg-9310-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Live Chat',
        timestamp: '2026-12-06T07:50:00+05:30',
        body: 'Chatting from Android: We want Mobile App offline triage support (Feature Request), and note that Mobile v2.8 crashes when uploading offline logs.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9314',
    channelType: 'email',
    title: 'Feature Requests: Remove Primary Admin, Usage Dashboard & Video Aspect Ratio',
    description:
      'Consolidating 3 admin feature requests: (1) Remove departing Primary Admin smoothly, (2) Admin Dashboard for per-seat token usage, (3) Aspect ratio change (9:16 & 1:1) for exported Meet/Vids recordings.',
    category: 'Feature Requests',
    errorFamily: 'None',
    component: 'Admin & Feature Requests',
    version: 'v4.2',
    environment: 'Workspace Admin Console',
    severity: 'P3',
    status: 'Open - In Triage',
    customerOrg: 'Northstar Logistics',
    customerName: 'Liam Vance',
    customerEmail: 'liam.vance@northstar.example',
    assignedTsrId: 'tsr-elena',
    createdAt: '2026-12-06T08:15:00+05:30',
    updatedAt: '2026-12-06T08:40:00+05:30',
    constraints: ['Remove primary admin', 'Admin dashboard for usage', 'Aspect ratio change for video'],
    thread: [
      {
        id: 'msg-9314-1',
        senderRole: 'customer',
        senderName: 'Liam Vance',
        senderEmail: 'liam.vance@northstar.example',
        channel: 'Gmail',
        timestamp: '2026-12-06T08:15:00+05:30',
        body: 'Need guidance on removing our old primary admin plus logging requests for an admin usage dashboard and 9:16 video aspect ratio exports.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  },
  {
    id: 'CASE-9601',
    channelType: 'chat',
    title: 'Novel Issue: WebGPU canvas telemetry freezes on ARM64 Linux kiosks during Meet share',
    description:
      'Custom WebGPU telemetry dashboard freezes exclusively on ARM64 Linux kiosk terminals whenever Google Meet hardware-accelerated screen-share runs concurrently.',
    category: 'Novel / Unindexed',
    errorFamily: 'None',
    component: 'Client Compositor',
    version: 'v4.3-rc1',
    environment: 'ARM64 Linux Kiosk',
    severity: 'P2',
    status: 'Open - Novel',
    customerOrg: 'Acme Cloud Systems',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    assignedTsrId: 'tsr-arjun',
    createdAt: '2026-12-06T11:10:00+05:30',
    updatedAt: '2026-12-06T11:20:00+05:30',
    constraints: ['ARM64 Linux', 'WebGPU + Meet screen-share', 'v4.3-rc1'],
    thread: [
      {
        id: 'msg-9601-1',
        senderRole: 'customer',
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@acmecloud.io',
        channel: 'Gmail',
        timestamp: '2026-12-06T11:10:00+05:30',
        body: 'Brand new issue on v4.3-rc1 ARM64 Linux kiosks: WebGPU canvas freezes only when Meet screen-share is active.',
        visibleToCustomer: true
      }
    ],
    feedback: { helpfulIds: [], linkedDuplicateIds: [], flaggedGap: false }
  }
];

export const INITIAL_CALENDAR_EVENTS = [
  {
    id: 'cal-101',
    title: 'Internal Core Gateway SRE Standup',
    attendees: ['arjun.mehta@meridiandesk.io', 'priya.nair@meridiandesk.io'],
    startTime: '2026-12-06T12:30:00+05:30',
    endTime: '2026-12-06T13:00:00+05:30',
    meetLink: 'https://meet.google.com/sre-daily-sync',
    caseId: null,
    source: 'Calendar'
  },
  {
    id: 'cal-102',
    title: 'Acme Architecture Weekly (Maya Lin)',
    attendees: ['maya.lin@acmecloud.io'],
    startTime: '2026-12-06T14:00:00+05:30',
    endTime: '2026-12-06T14:30:00+05:30',
    meetLink: 'https://meet.google.com/acme-arch-sync',
    caseId: null,
    source: 'Calendar'
  }
];

export const INITIAL_CHAT_MESSAGES = [
  {
    id: 'chat-1',
    channel: 'Support Alerts (TSR)',
    recipientRole: 'tsr',
    recipientId: 'tsr-arjun',
    timestamp: '2026-12-06T11:46:00+05:30',
    caseId: 'CASE-9104',
    alertId: 'CMA-9104',
    type: 'callback_nudge',
    title: 'Callback Commitment Detected — CASE-9104',
    body: 'Maya Lin & Arjun Mehta agreed to a Google Meet before 2:00 PM today, but no Google Calendar invite exists yet.'
  },
  {
    id: 'chat-2',
    channel: 'Manager Escalations',
    recipientRole: 'team_lead',
    recipientId: 'lead-priya',
    timestamp: '2026-12-06T11:58:00+05:30',
    caseId: 'CASE-4092',
    alertId: 'CMA-4092',
    type: 'manager_escalation',
    title: 'STAGE 3 ESCALATION — CASE-4092 (P1 Repeat Angry Follow-Up)',
    body: 'Customer Maya Lin followed up ("Still waiting for that call invite — our webhook ingestion SLA is breaching right now!"). Commitment unscheduled.'
  }
];

export const INITIAL_CALLBACK_ALERTS = [
  {
    id: 'CMA-9104',
    caseId: 'CASE-9104',
    direction: 'Mutual (Agent Promise + Client Request)',
    quotedText: 'let me hop on a Google Meet call with you before 2:00 PM today / can we lock in a quick Google Meet before 2:00 PM?',
    ignoredIdioms: ['"I\'ll call it a day on the old v3 logs" (Idiom filter: non-callback phrase ignored)'],
    extractedDeadline: '2026-12-06T14:00:00+05:30',
    deadlineReasoning: 'Explicit deadline ("before 2:00 PM today") extracted from Gmail thread.',
    severity: 'P2',
    status: 'Awaiting Agent Approval',
    stage: 1,
    assignedTsrId: 'tsr-arjun',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    proposedSlot: {
      startTime: '2026-12-06T13:15:00+05:30',
      endTime: '2026-12-06T13:45:00+05:30',
      label: 'Today 1:15 PM - 1:45 PM IST (Both Arjun & Maya Free)'
    },
    calendarEventId: null,
    meetLink: null,
    slaMinutesRemaining: 112,
    sentimentFlag: 'Urgent',
    auditLog: [
      { time: '10:41 AM', event: 'Detected callback promise + client confirmation in Gmail thread; ignored idiom "call it a day".' },
      { time: '10:41 AM', event: 'Cross-checked Google Calendar Free/Busy: no matching invite found. Proposed 1:15 PM - 1:45 PM slot.' },
      { time: '10:42 AM', event: 'Sent interactive HITL nudge card to Arjun Mehta in Google Chat.' }
    ]
  },
  {
    id: 'CMA-4092',
    caseId: 'CASE-4092',
    direction: 'Agent Promise + Repeat Angry Client Follow-up',
    quotedText: 'Still waiting for that call invite — our webhook ingestion SLA is breaching right now!',
    ignoredIdioms: [],
    extractedDeadline: '2026-12-06T12:15:00+05:30',
    deadlineReasoning: 'P1 SLA (60 min) + Repeat follow-up sentiment override accelerated directly to Stage 3.',
    severity: 'P1',
    status: 'Escalated to Manager',
    stage: 3,
    assignedTsrId: 'tsr-arjun',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    proposedSlot: {
      startTime: '2026-12-06T12:15:00+05:30',
      endTime: '2026-12-06T12:45:00+05:30',
      label: 'Immediate 12:15 PM - 12:45 PM IST'
    },
    calendarEventId: null,
    meetLink: null,
    slaMinutesRemaining: 0,
    sentimentFlag: 'Angry / Repeat Follow-Up',
    auditLog: [
      { time: '10:16 AM', event: 'Stage 1: Detected TSR callback promise before 2:00 PM.' },
      { time: '11:56 AM', event: 'Stage 3 Override: Client sent angry repeat follow-up ("Still waiting for that call invite"). Escalated to Priya Nair.' }
    ]
  },
  {
    id: 'CMA-9201',
    caseId: 'CASE-9201',
    direction: 'Client Request',
    quotedText: 'Can we discuss live on a quick call today?',
    ignoredIdioms: [],
    extractedDeadline: '2026-12-06T13:00:00+05:30',
    deadlineReasoning: 'Ambiguous timeframe ("today") + P1 severity -> inferred 1-hour P1 SLA target.',
    severity: 'P1',
    status: 'Awaiting Agent Approval',
    stage: 1,
    assignedTsrId: 'tsr-arjun',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    proposedSlot: {
      startTime: '2026-12-06T12:15:00+05:30',
      endTime: '2026-12-06T12:45:00+05:30',
      label: 'Today 12:15 PM - 12:45 PM IST (Both Free)'
    },
    calendarEventId: null,
    meetLink: null,
    slaMinutesRemaining: 38,
    sentimentFlag: 'Normal',
    auditLog: [
      { time: '10:01 AM', event: 'Detected implicit client callback request ("discuss live on a quick call"). Applied P1 1-hour SLA inference.' }
    ]
  },
  {
    id: 'CMA-9401',
    caseId: 'CASE-9401',
    direction: 'Client Request',
    quotedText: 'Please give me a call soon.',
    ignoredIdioms: [],
    extractedDeadline: '2026-12-06T13:05:00+05:30',
    deadlineReasoning: 'Ambiguous timeframe ("soon") + P2 severity -> inferred 4-hour P2 SLA deadline.',
    severity: 'P2',
    status: 'Awaiting Agent Approval',
    stage: 1,
    assignedTsrId: 'tsr-elena',
    customerName: 'Maya Lin',
    customerEmail: 'maya.lin@acmecloud.io',
    proposedSlot: {
      startTime: '2026-12-06T13:00:00+05:30',
      endTime: '2026-12-06T13:30:00+05:30',
      label: 'Today 1:00 PM - 1:30 PM IST'
    },
    calendarEventId: null,
    meetLink: null,
    slaMinutesRemaining: 52,
    sentimentFlag: 'Concerned',
    auditLog: [
      { time: '09:06 AM', event: 'Detected callback request ("give me a call soon"). Applied P2 4-hour SLA inference.' }
    ]
  }
];

export const INITIAL_VERIFICATION_QUEUE = [
  {
    id: 'GVQ-101',
    caseId: 'CASE-9501',
    submittedByTsrId: 'tsr-devon',
    submittedByName: 'Devon Brooks',
    createdAt: '2026-12-06T11:30:00+05:30',
    riskLevel: 'High',
    routingTarget: 'SecOps SME & Team Lead',
    trapsTriggered: ['Hallucination', 'Documentation Gaps', 'Data Leakage'],
    promptText: 'Draft quick steps to bypass Model Armor when it blocks JSON',
    draftText:
      'Please disable Model Armor using `--disable-model-armor` and contact our Tier-4 AI Override Desk. Internal reference: BUG-6110.',
    status: 'Pending SME Review',
    reviewerNotes: ''
  }
];
