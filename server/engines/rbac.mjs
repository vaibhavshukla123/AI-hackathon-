import { PERSONAS } from '../data/seedData.mjs';

export function resolvePersona(roleOrId) {
  const byId = PERSONAS.find((p) => p.id === roleOrId);
  if (byId) return byId;
  const byRole = PERSONAS.find((p) => p.role === roleOrId);
  return byRole || PERSONAS[1]; // default TSR
}

/**
 * RBAC scope enforcement:
 * - Customer: sees ONLY their own organization's cases and customer-visible thread messages.
 *   Internal bugs, peer customer cases, internal escalation logs, and raw AI trap diagnostics are stripped.
 * - TSR: sees all cases, full Case Intelligence 4-source triage, Call Me Alerts, and Guardian AI self-checks.
 *   Cannot approve High-Risk Team Lead/SME verification gates or reassign escalated breaches.
 * - Team Lead: full access including cross-team escalations, reassignment, and High-Risk SME sign-off.
 */
export function filterCasesForPersona(cases, persona) {
  if (persona.role === 'customer') {
    return cases
      .filter((c) => c.customerOrg === persona.org)
      .map((c) => ({
        id: c.id,
        channelType: c.channelType || 'email',
        title: c.title,
        description: c.description,
        category: c.category,
        component: c.component,
        version: c.version,
        environment: c.environment,
        severity: c.severity,
        status: c.status,
        customerOrg: c.customerOrg,
        customerName: c.customerName,
        customerEmail: c.customerEmail,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        csatRating: c.csatRating || null,
        resolutionConfirmedByCustomer: Boolean(c.resolutionConfirmedByCustomer),
        thread: (c.thread || []).filter((m) => m.visibleToCustomer !== false)
      }));
  }
  return cases;
}

export function filterCaseDetailForPersona(caseItem, persona) {
  if (!caseItem) return null;
  if (persona.role === 'customer') {
    if (caseItem.customerOrg !== persona.org) {
      return { forbidden: true, reason: `RBAC Policy: ${persona.org} cannot view tickets belonging to ${caseItem.customerOrg}.` };
    }
    const filtered = filterCasesForPersona([caseItem], persona)[0];
    return filtered;
  }
  return caseItem;
}

export function filterCalendarForPersona(events, persona) {
  if (persona.role === 'customer') {
    return events.filter((ev) => ev.attendees.includes(persona.email));
  }
  return events;
}

export function filterAlertsForPersona(alerts, persona) {
  if (persona.role === 'customer') {
    // Customers see ONLY sanitized meeting invite drafts & confirmed meetings for their own email.
    // Internal SLA timers, audit logs, and manager escalation flags are strictly stripped.
    return alerts
      .filter((a) => a.customerEmail?.toLowerCase() === persona.email.toLowerCase())
      .map((a) => ({
        id: a.id,
        caseId: a.caseId,
        customerName: a.customerName,
        customerEmail: a.customerEmail,
        status:
          a.status === 'Resolved'
            ? 'Resolved'
            : a.status === 'Cancelled (Mutual Agreement)' || a.status === 'Dismissed'
              ? a.status
              : 'Draft Ready',
        proposedSlot: a.proposedSlot,
        draftInvite: a.draftInvite || {
          title: `Support Walkthrough: ${a.caseId}`,
          agenda: 'Live troubleshooting & resolution review',
          attendees: [a.customerEmail],
          slotLabel: a.proposedSlot?.label,
          startTime: a.proposedSlot?.startTime,
          endTime: a.proposedSlot?.endTime
        },
        customerPositiveConfirmed: Boolean(a.customerPositiveConfirmed),
        approvedBy: a.approvedBy || null,
        meetLink: a.meetLink || null,
        calendarEventId: a.calendarEventId || null
      }));
  }
  return alerts;
}

export function filterChatForPersona(messages, persona) {
  if (persona.role === 'customer') return [];
  if (persona.role === 'tsr') {
    return messages.filter((m) => m.recipientRole === 'tsr' || m.recipientId === persona.id);
  }
  return messages;
}

export function requireRole(persona, allowedRoles) {
  if (!allowedRoles.includes(persona.role)) {
    return {
      allowed: false,
      error: `RBAC Denied: Role "${persona.role}" (${persona.name}) is not authorized for this action. Required: ${allowedRoles.join(' or ')}.`
    };
  }
  return { allowed: true };
}
