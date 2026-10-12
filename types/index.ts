export type SessionStatus = 'idle' | 'broadcasting' | 'stopped';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  deviceId: string;
  sessionId: string;
  timestamp: string;
  synced: boolean;
}

export interface Session {
  id: string;
  courseCode: string;
  lecturerId: string;
  startTime: string;
  endTime: string | null;
  status: SessionStatus;
  attendanceCount: number;
  writerGeneration?: string;
  localRevision?: number;
}

export interface BLEPacket {
  sessionId: string;
  courseCode: string;
  lecturerId: string;
  timestamp: string;
  hopCount: number;
  ttl: number;
  packetId: string;
}

export interface RosterEntry {
  shortId: string;
  admissionNumber: string;
  name: string;
  courseCode: string;
}

export interface ResolvedAttendance {
  shortId: string;
  admissionNumber: string;
  name: string;
  timestamp: string;
  deviceId: string;
}
