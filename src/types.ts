export type UserRole = 'customer' | 'tsr' | 'team_lead';

export interface Persona {
  id: string;
  role: UserRole;
  name: string;
  title: string;
  org: string;
  email: string;
  avatarInitials: string;
  permissions: string[];
}

export interface ThreadMessage {
  id: string;
  senderRole: 'customer' | 'tsr';
  senderName: string;
  senderEmail: string;
  channel: string;
  timestamp: string;
  body: string;
  visibleToCustomer?: boolean;
  guardianVerified?: boolean;
  isBotSimulated?: boolean;
  isInternalNote?: boolean;
}

export interface SupportCase {
  id: string;
  channelType?: 'chat' | 'email';
  title: string;
  description: string;
  category: string;
  errorFamily?: string;
  component: string;
  version: string;
  environment: string;
  severity: 'P1' | 'P2' | 'P3';
  status: string;
  customerOrg: string;
  customerName: string;
  customerEmail: string;
  assignedTsrId?: string;
  createdAt: string;
  updatedAt: string;
  constraints?: string[];
  csatRating?: string | null;
  resolutionConfirmedByCustomer?: boolean;
  thread: ThreadMessage[];
  feedback?: {
    helpfulIds: string[];
    linkedDuplicateIds: string[];
    flaggedGap: boolean;
  };
}

export interface PrecedentMatch {
  sourceType: 'Known Bug' | 'Playbook' | 'Past Resolved Case' | 'Active Current Case';
  id: string;
  buganizerId?: string;
  title: string;
  confidence: number;
  matchedReasons: string[];
  versionStatus: 'Compatible' | 'Version Drift';
  versionWarning: string | null;
  status?: string;
  severity?: string;
  component?: string;
  affectedVersions?: string[];
  applicableVersions?: string[];
  version?: string;
  ownerTeam?: string;
  owner?: string;
  summary?: string;
  workaround?: string;
  steps?: string[];
  deprecatedFlagsToAvoid?: string[];
  customerOrg?: string;
  resolutionStatus?: string;
  verified?: boolean;
  resolutionSummary?: string;
  assignedTsrId?: string;
}

export interface CaseIntelligenceResult {
  caseId: string;
  signals: {
    component: string;
    version: string;
    environment: string;
    errorFamily: string;
    symptoms: string[];
    recentChanges: string[];
    constraints: string[];
  };
  topConfidence: number;
  isNovelIssue: boolean;
  concurrentAlert: {
    detected: boolean;
    peerCaseId?: string;
    message: string;
  };
  results: {
    bugs: PrecedentMatch[];
    playbooks: PrecedentMatch[];
    pastCases: PrecedentMatch[];
    activeCases: PrecedentMatch[];
  };
  synthesis: {
    headline: string;
    recommendedSteps: string[];
    quickResolution?: string;
    safeClientReply?: string;
    internalTriageNote?: string;
    groundingCitations: string[];
  };
}

export interface CallbackAlert {
  id: string;
  caseId: string;
  direction: string;
  quotedText: string;
  ignoredIdioms: string[];
  extractedDeadline: string;
  deadlineReasoning: string;
  severity: string;
  status: string;
  stage: 1 | 2 | 3;
  assignedTsrId: string;
  customerName: string;
  customerEmail: string;
  proposedSlot: {
    startTime: string;
    endTime: string;
    label: string;
  };
  draftInvite?: {
    title: string;
    agenda: string;
    attendees: string[];
    slotLabel?: string;
    startTime?: string;
    endTime?: string;
  };
  customerPositiveConfirmed?: boolean;
  approvedBy?: string | null;
  calendarEventId: string | null;
  meetLink: string | null;
  slaMinutesRemaining: number;
  sentimentFlag: string;
  auditLog: { time: string; event: string }[];
}

export interface CalendarEvent {
  id: string;
  title: string;
  attendees: string[];
  startTime: string;
  endTime: string;
  meetLink: string;
  caseId: string | null;
  source: string;
}

export interface ChatMessage {
  id: string;
  channel: string;
  recipientRole: string;
  recipientId: string;
  timestamp: string;
  caseId: string;
  alertId?: string;
  type: string;
  title: string;
  body: string;
}

export interface VerificationQueueItem {
  id: string;
  caseId: string;
  submittedByTsrId: string;
  submittedByName: string;
  createdAt: string;
  riskLevel: string;
  routingTarget: string;
  trapsTriggered: string[];
  promptText: string;
  draftText: string;
  status: string;
  reviewerNotes: string;
}

export interface GuardianEvaluation {
  decisionFlowStage: string;
  riskLevel: 'Low' | 'Medium' | 'High';
  canDeliverDirectly: boolean;
  requiresSmeApproval: boolean;
  routingOwner: string;
  verificationAction: string;
  trapsDetected: {
    trap: string;
    severity: string;
    title: string;
    whatIsRisk: string;
    whyItMatters: string;
    guidedAction: string;
    matchedEvidence: string[];
  }[];
  trapsClearedCount: number;
  dataLeaksDetected: {
    category: string;
    tokens: string[];
    guidance: string;
  }[];
  safeRewrite: string;
}

export interface CustomerGuardianEvaluation {
  safeToSend: boolean;
  riskLevel: 'Clean' | 'Advisory' | 'High';
  risks: {
    type: string;
    severity: string;
    title: string;
    detail: string;
    guidance: string;
  }[];
  suggestions: string[];
  sanitizedPreview: string;
}

export interface WorkspacePayload {
  persona: Persona;
  allPersonas: Persona[];
  supportTeam: { id: string; name: string; email: string; specialty: string; load: number }[];
  slaPolicies: { severity: string; label: string; callbackSlaMinutes: number; escalationThresholdMinutes: number; description: string }[];
  cases: SupportCase[];
  callbackAlerts: CallbackAlert[];
  calendarEvents: CalendarEvent[];
  chatMessages: ChatMessage[];
  clusters: {
    key: string;
    component: string;
    version: string;
    cases: { id: string; title: string; customerOrg: string; severity: string; assignedTsrId: string }[];
    linkedBugId: string | null;
    linkedBugStatus: string;
    impactedOrgs: number;
  }[];
  verificationQueue: VerificationQueueItem[];
  auditTrail: { id: string; timestamp: string; module: string; actor: string; caseId: string; summary: string }[];
  knowledgeStats: {
    bugsCount: number;
    playbooksCount: number;
    historicalCount: number;
    activeCount: number;
  } | null;
}
