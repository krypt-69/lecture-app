import { doc, getDoc, setDoc, updateDoc } from '@react-native-firebase/firestore';
import { db } from './firebase';
import { importRoster } from './storage';

interface CloudRosterDoc {
  courseCode: string;
  lecturerUid: string;
  students: Array<{ admissionNumber: string; name: string }>;
}

/**
 * Pulls a roster from Firestore and writes it into the local SQLite roster table.
 * Returns the number of students imported.
 * Throws on: missing document, empty students array, malformed data.
 */
export async function pullRosterForCourse(courseCode: string): Promise<number> {
  const normalized = courseCode.trim().toUpperCase();
  if (!normalized) {
    throw new Error('Course code is required.');
  }

  const ref = doc(db, 'rosters', normalized);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    throw new Error(`No cloud roster found for ${normalized}.`);
  }

  const data = snap.data() as CloudRosterDoc;

  if (!Array.isArray(data.students) || data.students.length === 0) {
    throw new Error(`Cloud roster for ${normalized} has no students.`);
  }

  const entries = data.students
    .filter((s) => s && s.admissionNumber && s.name)
    .map((s) => ({
      admissionNumber: s.admissionNumber,
      name: s.name,
      courseCode: normalized,
    }));

  if (entries.length === 0) {
    throw new Error(`Cloud roster for ${normalized} contains no valid entries.`);
  }

  importRoster(entries);
  return entries.length;
}

// ============================================================
// Sessions
// ============================================================

interface CloudSessionDoc {
  sessionId: string;
  courseCode: string;
  lecturerUid: string;
  startTime: string;
  endTime: string | null;
  status: 'active' | 'ended' | 'interrupted';
  attendanceCount: number;
  writerGeneration: string;
  localRevision: number;
  createdAt: string;
  updatedAt: string;
}

export async function writeSessionToCloud(input: {
  sessionId: string;
  courseCode: string;
  lecturerUid: string;
  startTime: string;
  endTime: string | null;
  status: 'active' | 'ended' | 'interrupted';
  attendanceCount: number;
  writerGeneration: string;
  localRevision: number;
}): Promise<void> {
  const now = new Date().toISOString();
  const payload: CloudSessionDoc = {
    ...input,
    createdAt: now,
    updatedAt: now,
  };
  await setDoc(doc(db, 'sessions', input.sessionId), payload);
}

export async function updateSessionInCloud(
  sessionId: string,
  fields: Partial<
    Pick<CloudSessionDoc,
      'endTime' | 'status' | 'attendanceCount' | 'localRevision'>
  >,
): Promise<void> {
  const payload = {
    ...fields,
    updatedAt: new Date().toISOString(),
  };
  await updateDoc(doc(db, 'sessions', sessionId), payload);
}

// ============================================================
// Attendance
// ============================================================

export async function writeAttendanceToCloud(input: {
  eventId: string;
  sessionId: string;
  lecturerUid: string;
  studentAdmission: string | null;   // null when unresolved
  transportShortHash: string;
  observationTimestamp: string;
  deviceId: string;
  writerGeneration: string;
  source?: 'BLE' | 'MANUAL';
}): Promise<void> {
  const ref = doc(db, 'attendance', input.eventId);
  const now = new Date().toISOString();

  // Write 1: create as UNRESOLVED at revision 1.
  await setDoc(ref, {
    eventId: input.eventId,
    sessionId: input.sessionId,
    lecturerUid: input.lecturerUid,
    studentId: null,
    transportShortHash: input.transportShortHash,
    observationTimestamp: input.observationTimestamp,
    deviceId: input.deviceId,
    status: 'UNRESOLVED',
    source: input.source ?? 'BLE',
    writerGeneration: input.writerGeneration,
    localRevision: 1,
    createdAt: now,
    updatedAt: now,
  });

  // Write 2: promote to VERIFIED if we resolved a student.
  if (input.studentAdmission) {
    await updateDoc(ref, {
      studentId: input.studentAdmission,
      status: 'VERIFIED',
      localRevision: 2,
      updatedAt: new Date().toISOString(),
    });
  }
}
