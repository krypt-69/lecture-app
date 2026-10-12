import * as SQLite from 'expo-sqlite';
import { Session, AttendanceRecord } from '../types';
import { generateStudentId } from '../utils/studentId';

const db = SQLite.openDatabaseSync('lecturer_app.db');

export const initDatabase = (): void => {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      courseCode TEXT NOT NULL,
      lecturerId TEXT NOT NULL,
      startTime TEXT NOT NULL,
      endTime TEXT,
      status TEXT NOT NULL,
      attendanceCount INTEGER DEFAULT 0,
      writerGeneration TEXT DEFAULT '',
      localRevision INTEGER DEFAULT 1
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS attendance (
      id TEXT PRIMARY KEY,
      studentId TEXT NOT NULL,
      deviceId TEXT NOT NULL,
      sessionId TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      synced INTEGER DEFAULT 0
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS roster (
      shortId TEXT PRIMARY KEY,
      admissionNumber TEXT NOT NULL,
      name TEXT NOT NULL,
      courseCode TEXT NOT NULL
    );
  `);

  // Idempotent schema upgrade for existing installs.
  const sessionCols = db.getAllSync<{ name: string }>(`PRAGMA table_info(sessions)`);
  const hasWriterGen = sessionCols.some((c) => c.name === 'writerGeneration');
  const hasLocalRev  = sessionCols.some((c) => c.name === 'localRevision');
  if (!hasWriterGen) {
    db.execSync(`ALTER TABLE sessions ADD COLUMN writerGeneration TEXT DEFAULT ''`);
  }
  if (!hasLocalRev) {
    db.execSync(`ALTER TABLE sessions ADD COLUMN localRevision INTEGER DEFAULT 1`);
  }
};

// ─── ROSTER ────────────────────────────────────────────────

export interface RosterEntry {
  shortId: string;
  admissionNumber: string;
  name: string;
  courseCode: string;
}

export const seedTestRoster = (courseCode: string): void => {
  const students = [
    { admission: 'I132/G/13677/24', name: 'Kennedy Kihiu' },
    { admission: 'I132/G/13678/24', name: 'Alice Wanjiru' },
    { admission: 'I132/G/13679/24', name: 'Brian Otieno' },
    { admission: 'I132/G/13680/24', name: 'Carol Muthoni' },
    { admission: 'I132/G/13681/24', name: 'David Kamau' },
  ];

  for (const s of students) {
    const shortId = generateStudentId(s.admission);
    db.runSync(
      `INSERT OR REPLACE INTO roster (shortId, admissionNumber, name, courseCode)
       VALUES (?, ?, ?, ?)`,
      [shortId, s.admission, s.name, courseCode]
    );
  }
};

export const getRosterEntry = (shortId: string): RosterEntry | null => {
  const row = db.getFirstSync<RosterEntry>(
    `SELECT * FROM roster WHERE shortId LIKE ? || '%'`,
    [shortId]
  );
  return row ?? null;
};

export const getRosterByCourse = (courseCode: string): RosterEntry[] => {
  return db.getAllSync<RosterEntry>(
    `SELECT * FROM roster WHERE courseCode = ?`,
    [courseCode]
  );
};

export const importRoster = (entries: Omit<RosterEntry, 'shortId'>[]): void => {
  for (const e of entries) {
    const shortId = generateStudentId(e.admissionNumber);
    db.runSync(
      `INSERT OR REPLACE INTO roster (shortId, admissionNumber, name, courseCode)
       VALUES (?, ?, ?, ?)`,
      [shortId, e.admissionNumber, e.name, e.courseCode]
    );
  }
};

// ─── SESSIONS ──────────────────────────────────────────────

export const saveSession = (session: Session): void => {
  db.runSync(
    `INSERT OR REPLACE INTO sessions
     (id, courseCode, lecturerId, startTime, endTime, status, attendanceCount,
      writerGeneration, localRevision)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      session.id,
      session.courseCode,
      session.lecturerId,
      session.startTime,
      session.endTime ?? null,
      session.status,
      session.attendanceCount,
      session.writerGeneration ?? '',
      session.localRevision ?? 1,
    ]
  );
};

export const updateSession = (
  sessionId: string,
  fields: Partial<Session>
): void => {
  if (fields.localRevision !== undefined) {
    db.runSync(
      `UPDATE sessions SET status = ?, endTime = ?, attendanceCount = ?, localRevision = ? WHERE id = ?`,
      [
        fields.status ?? 'broadcasting',
        fields.endTime ?? null,
        fields.attendanceCount ?? 0,
        fields.localRevision,
        sessionId,
      ]
    );
  } else {
    db.runSync(
      `UPDATE sessions SET status = ?, endTime = ?, attendanceCount = ? WHERE id = ?`,
      [
        fields.status ?? 'broadcasting',
        fields.endTime ?? null,
        fields.attendanceCount ?? 0,
        sessionId,
      ]
    );
  }
};

export const getAllSessions = (): Session[] => {
  return db.getAllSync<Session>(
    `SELECT * FROM sessions ORDER BY startTime DESC`
  );
};

// ─── ATTENDANCE ────────────────────────────────────────────

export const saveAttendance = (record: AttendanceRecord): void => {
  db.runSync(
    `INSERT OR IGNORE INTO attendance
     (id, studentId, deviceId, sessionId, timestamp, synced)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      record.id,
      record.studentId,
      record.deviceId,
      record.sessionId,
      record.timestamp,
      record.synced ? 1 : 0,
    ]
  );
};

export const getAttendanceBySession = (sessionId: string): AttendanceRecord[] => {
  const rows = db.getAllSync<any>(
    `SELECT * FROM attendance WHERE sessionId = ? ORDER BY timestamp ASC`,
    [sessionId]
  );
  return rows.map(r => ({ ...r, synced: r.synced === 1 }));
};

export const clearRoster = (courseCode: string): void => {
  db.runSync(`DELETE FROM roster WHERE courseCode = ?`, [courseCode]);
};
