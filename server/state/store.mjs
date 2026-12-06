import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INITIAL_CASES,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CHAT_MESSAGES,
  INITIAL_CALLBACK_ALERTS,
  INITIAL_VERIFICATION_QUEUE
} from '../data/seedData.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORE_PATH = path.join(__dirname, 'workspace.json');

function cloneSeed() {
  return {
    cases: structuredClone(INITIAL_CASES),
    calendarEvents: structuredClone(INITIAL_CALENDAR_EVENTS),
    chatMessages: structuredClone(INITIAL_CHAT_MESSAGES),
    callbackAlerts: structuredClone(INITIAL_CALLBACK_ALERTS),
    verificationQueue: structuredClone(INITIAL_VERIFICATION_QUEUE),
    auditTrail: [
      {
        id: 'aud-1',
        timestamp: '2026-12-06T10:42:00+05:30',
        module: 'Call Me Alert',
        actor: 'System',
        caseId: 'CASE-9104',
        summary: 'Detected Google Meet commitment & nudged Arjun Mehta in Google Chat.'
      },
      {
        id: 'aud-2',
        timestamp: '2026-12-06T11:30:00+05:30',
        module: 'Guardian AI',
        actor: 'Devon Brooks',
        caseId: 'CASE-9501',
        summary: 'Blocked risky Model Armor draft and routed GVQ-101 to SecOps SME & Team Lead.'
      },
      {
        id: 'aud-3',
        timestamp: '2026-12-06T11:56:00+05:30',
        module: 'Call Me Alert',
        actor: 'System',
        caseId: 'CASE-4092',
        summary: 'Escalated CASE-4092 to Priya Nair (Team Lead) on P1 angry repeat follow-up.'
      }
    ]
  };
}

let state = null;
state = loadState();

export function loadState() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      return JSON.parse(raw);
    }
  } catch {
    // Fallback to seed on parse failure
  }
  const seeded = cloneSeed();
  saveState(seeded);
  return seeded;
}

export function getState() {
  return state;
}

export function saveState(next = state) {
  state = next;
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
  return state;
}

export function resetState() {
  const seeded = cloneSeed();
  return saveState(seeded);
}
