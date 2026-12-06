import { SLA_POLICIES, SUPPORT_TEAM } from '../data/seedData.mjs';

// False-positive idioms containing "call" or "meet" that are NOT callback commitments
const IDIOM_FILTERS = [
  { rx: /call it a day/i, label: '"call it a day" (idiom)' },
  { rx: /so-called/i, label: '"so-called" (adjective)' },
  { rx: /api call|system call|function call|rpc call|tool call/i, label: 'technical "API/function call"' },
  { rx: /call stack|call trace/i, label: 'technical "call stack/trace"' },
  { rx: /meet the requirements|meet sla|meets expectations/i, label: '"meet requirements/SLA" (non-meeting)' }
];

// Genuine callback commitment phrases (explicit + implicit)
const CALLBACK_PATTERNS = [
  /hop on (?:a |the )?(?:quick )?(?:google )?meet/i,
  /jump on (?:a |the )?(?:quick )?(?:google )?meet/i,
  /(?:quick|live|brief) (?:call|meet|sync|huddle)/i,
  /give you a call|give me a call|call you (?:back|around|before|shortly|soon|today)/i,
  /can we (?:discuss|walk through|talk) live/i,
  /schedule (?:a |the )?(?:call|meet|meeting)/i,
  /lock in (?:a |the )?(?:google )?meet/i,
  /need (?:a )?callback/i
];

// Positive response to a meeting / callback proposal
const POSITIVE_MEETING_RESPONSE_PATTERNS = [
  /^(?:yes|yeah|yep|sure|ok|okay|sounds good|works for me|let'?s do it|please send|go ahead|happy to|available|that works|let'?s meet|let'?s schedule|yes please)\b/i,
  /\b(?:works for me|sounds good|yes,?\s*(?:let'?s|please|i'?m free|we can)|send (?:the )?(?:meet|calendar|meeting) invite|happy to (?:meet|hop on|join)|available (?:at|today|for)|ready for (?:the )?(?:meet|call)|can we lock in)\b/i
];

// Deferred or declined phrases
const DEFERRAL_DECLINE_PATTERNS = [
  /email works better|no need for a (?:meet|call)|skip the call|cancel the call|don't need a call/i,
  /postpone (?:the )?(?:call|meet) until tomorrow|let's move the call to next week/i
];

// Repeat / angry follow-up override phrases
const ANGRY_REPEAT_PATTERNS = [
  /still waiting for that call|waiting on that invite|where is the (?:meet|call) invite|breaching right now|nobody called/i,
  /unacceptable delay|escalate this immediately/i
];

export function analyzeMessageForCallback(messageText, senderRole, severity = 'P2') {
  const text = String(messageText || '');
  const ignoredIdioms = [];
  let sanitizedForCheck = text;

  for (const idiom of IDIOM_FILTERS) {
    const match = text.match(idiom.rx);
    if (match) {
      ignoredIdioms.push(`"${match[0]}" (${idiom.label} ignored)`);
      sanitizedForCheck = sanitizedForCheck.replace(idiom.rx, ' ');
    }
  }

  const isDeferredOrDeclined = DEFERRAL_DECLINE_PATTERNS.some((rx) => rx.test(sanitizedForCheck));
  const isAngryRepeat = ANGRY_REPEAT_PATTERNS.some((rx) => rx.test(sanitizedForCheck));
  const isPositiveMeetingResponse =
    senderRole === 'customer' &&
    !isDeferredOrDeclined &&
    POSITIVE_MEETING_RESPONSE_PATTERNS.some((rx) => rx.test(sanitizedForCheck));
  const hasCallbackIntent = CALLBACK_PATTERNS.some((rx) => rx.test(sanitizedForCheck)) || isPositiveMeetingResponse;

  // Deadline inference
  const policy = SLA_POLICIES.find((p) => p.severity === severity) || SLA_POLICIES[1];
  let deadlineReasoning = `Ambiguous or open timeframe + ${severity} SLA -> inferred ${policy.callbackSlaMinutes / 60}-hour policy window.`;
  let slaMinutesRemaining = policy.callbackSlaMinutes;

  const explicitTime = text.match(/before\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))|around\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm))/i);
  if (explicitTime) {
    deadlineReasoning = `Explicit timeframe ("${explicitTime[0]}") extracted from message.`;
    slaMinutesRemaining = Math.min(policy.callbackSlaMinutes, 110);
  } else if (/shortly|soon|asap|right now/i.test(text)) {
    deadlineReasoning = `Implicit urgency ("soon/shortly") + ${severity} SLA -> ${policy.callbackSlaMinutes / 60}h target (${policy.escalationThresholdMinutes}m escalation threshold).`;
    slaMinutesRemaining = Math.round(policy.callbackSlaMinutes * 0.6);
  }

  return {
    hasCallbackIntent,
    isPositiveMeetingResponse,
    isDeferredOrDeclined,
    isAngryRepeat,
    ignoredIdioms,
    direction: senderRole === 'customer' ? 'Client Request' : 'Agent Promise',
    deadlineReasoning,
    slaMinutesRemaining
  };
}

export function buildMeetingInviteDraft(caseItem, tsr, slot) {
  return {
    title: `Support Walkthrough: ${caseItem.id} — ${caseItem.component}`,
    agenda: `Review ${caseItem.title} (${caseItem.version}) and confirm resolution steps.`,
    attendees: [tsr.email, caseItem.customerEmail],
    slotLabel: slot.label,
    startTime: slot.startTime,
    endTime: slot.endTime
  };
}

/**
 * Find next open 30-min slot where both TSR and Customer are free
 */
export function findAllCandidateSlots(calendarEvents, tsrEmail, customerEmail) {
  const candidateSlots = [
    { start: '2026-12-06T12:15:00+05:30', end: '2026-12-06T12:45:00+05:30', label: 'Today 12:15 PM - 12:45 PM IST' },
    { start: '2026-12-06T13:15:00+05:30', end: '2026-12-06T13:45:00+05:30', label: 'Today 1:15 PM - 1:45 PM IST' },
    { start: '2026-12-06T14:45:00+05:30', end: '2026-12-06T15:15:00+05:30', label: 'Today 2:45 PM - 3:15 PM IST' },
    { start: '2026-12-06T16:00:00+05:30', end: '2026-12-06T16:30:00+05:30', label: 'Today 4:00 PM - 4:30 PM IST' }
  ];

  return candidateSlots.map((slot) => {
    const sTime = new Date(slot.start).getTime();
    const eTime = new Date(slot.end).getTime();
    const conflict = calendarEvents.some((ev) => {
      const involvesParty = ev.attendees.includes(tsrEmail) || ev.attendees.includes(customerEmail);
      if (!involvesParty) return false;
      const evStart = new Date(ev.startTime).getTime();
      const evEnd = new Date(ev.endTime).getTime();
      return sTime < evEnd && eTime > evStart;
    });
    return {
      startTime: slot.start,
      endTime: slot.end,
      available: !conflict,
      label: `${slot.label} ${conflict ? '(Busy)' : '(Both Free)'}`
    };
  });
}

export function findNextFreeSlot(calendarEvents, tsrEmail, customerEmail) {
  const slots = findAllCandidateSlots(calendarEvents, tsrEmail, customerEmail);
  return slots.find((s) => s.available) || { ...slots[3], label: `${slots[3].label.replace('(Busy)', '')} (Fallback Slot)` };
}

export function findExistingMeetingForCase(calendarEvents, caseItem, tsrEmail) {
  return calendarEvents.find((ev) => {
    if (ev.caseId && ev.caseId === caseItem.id) return true;
    const hasCustomer = ev.attendees.some((a) => a.toLowerCase() === caseItem.customerEmail.toLowerCase());
    const hasTsr = tsrEmail && ev.attendees.some((a) => a.toLowerCase() === tsrEmail.toLowerCase());
    const mentionsCase = ev.title.toUpperCase().includes(caseItem.id);
    return hasCustomer && (hasTsr || mentionsCase);
  });
}

/**
 * STAGE 2: Closed-Loop Reconciliation
 * Checks if a calendar event (created via 1-click OR manually out-of-band) matches an open alert.
 */
export function reconcileAlertsWithCalendar(alerts, calendarEvents, cases) {
  const newlyResolved = [];

  for (const alert of alerts) {
    if (alert.status === 'Resolved' || alert.status === 'Cancelled (Mutual Agreement)' || alert.status === 'Dismissed') continue;
    const linkedCase = cases.find((c) => c.id === alert.caseId);
    const tsr = SUPPORT_TEAM.find((t) => t.id === alert.assignedTsrId);

    const matchingEvent = calendarEvents.find((ev) => {
      if (ev.caseId && ev.caseId === alert.caseId) return true;
      const hasCustomer = ev.attendees.some((a) => a.toLowerCase() === alert.customerEmail.toLowerCase());
      const hasTsr = tsr && ev.attendees.some((a) => a.toLowerCase() === tsr.email.toLowerCase());
      const mentionsCase = ev.title.toUpperCase().includes(alert.caseId);
      return hasCustomer && (hasTsr || mentionsCase);
    });

    if (matchingEvent) {
      alert.status = 'Resolved';
      alert.stage = 2;
      alert.calendarEventId = matchingEvent.id;
      alert.meetLink = matchingEvent.meetLink || 'https://meet.google.com/auto-reconciled-sync';
      const methodLabel = matchingEvent.source === 'Manual Out-of-Band' ? 'Out-of-Band Manual Calendar Sync' : '1-Click Google Chat HITL Approval';
      alert.auditLog.push({
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        event: `Stage 2 Auto-Resolved (${methodLabel}): Matched Google Calendar event "${matchingEvent.title}" (${matchingEvent.id}).`
      });
      if (linkedCase && linkedCase.status === 'SLA At Risk') {
        linkedCase.status = 'Callback Scheduled';
      }
      newlyResolved.push({ alertId: alert.id, caseId: alert.caseId, eventId: matchingEvent.id, methodLabel });
    }
  }

  return newlyResolved;
}
