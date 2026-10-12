import {
  View, Text, StyleSheet, TouchableOpacity,
  FlatList, Alert, StatusBar, PermissionsAndroid,
  Platform, ScrollView, Modal, TextInput
} from 'react-native';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { State } from 'react-native-ble-plx';
import { Colors } from '../constants/colors';
import {
  checkBluetoothState, startAdvertising,
  stopAdvertising, generateId, manager,
} from '../services/ble';
import {
  saveSession, updateSession, saveAttendance,
  getRosterEntry, seedTestRoster, getRosterByCourse,
  RosterEntry
} from '../services/storage';
import { AttendanceRecord } from '../types';
import { uuidv4 } from '../utils/uuid';
import { writeSessionToCloud, updateSessionInCloud, writeAttendanceToCloud } from '../services/cloudSync';
import { auth } from '../services/firebase';

interface ResolvedStudent {
  id: string;
  shortId: string;
  name: string;
  admissionNumber: string;
  timestamp: string;
}

export default function SessionScreen() {
  const { sessionId, courseCode, lecturerId } = useLocalSearchParams<{
    sessionId: string;
    courseCode: string;
    lecturerId: string;
  }>();

  const [status, setStatus]           = useState<'starting' | 'broadcasting' | 'stopped'>('starting');
  const [students, setStudents]       = useState<ResolvedStudent[]>([]);
  const [elapsed, setElapsed]         = useState(0);
  const [radioMode, setRadioMode]     = useState<'advertising' | 'scanning'>('advertising');
  const [log, setLog]                 = useState('Initializing...');
  const [debugLines, setDebugLines]   = useState<string[]>([]);
  const [showDebug, setShowDebug]     = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualSearch, setManualSearch] = useState('');
  const manualRoster = useMemo(() => getRosterByCourse(courseCode), [courseCode]);

  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const cycleRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const seenDevices = useRef<Set<string>>(new Set());
  const writerGenerationRef = useRef<string | null>(null);
  const localRevisionRef = useRef<number>(1);
  const shortSession = sessionId.split('-')[0];

  useEffect(() => {
    seedTestRoster(courseCode);
    const startTimeIso = new Date().toISOString();
    const genId = uuidv4();
    writerGenerationRef.current = genId;
    localRevisionRef.current = 1;

    saveSession({
      id: sessionId,
      courseCode,
      lecturerId,
      startTime: startTimeIso,
      endTime: null,
      status: 'broadcasting',
      attendanceCount: 0,
      writerGeneration: genId,
      localRevision: 1,
    });

    const uid = auth.currentUser?.uid;
    console.log('[Diag] session start — uid:', uid, 'sessionId:', sessionId);
    if (!uid) {
      console.warn('[Cloud] skipped: auth.currentUser is null');
    } else {
      console.log('[Cloud] writing session to Firestore...');
      writeSessionToCloud({
        sessionId,
        courseCode,
        lecturerUid: uid,
        startTime: startTimeIso,
        endTime: null,
        status: 'active',
        attendanceCount: 0,
        writerGeneration: genId,
        localRevision: 1,
      })
        .then(() => console.log('[Cloud] session write SUCCEEDED'))
        .catch((e: any) => {
          console.warn('[Cloud] session create failed:', e?.message);
          console.warn('[Cloud] error code:', e?.code);
          console.warn('[Cloud] error object:', JSON.stringify(e));
        });
    }
    startSession();
    startTimer();
    return () => cleanup();
  }, []);

  const addLog = (msg: string) => {
    setDebugLines(prev => {
      if (prev.length > 50) return prev;
      return [...prev, `${new Date().toLocaleTimeString()}: ${msg}`];
    });
  };

  const startTimer = () => {
    timerRef.current = setInterval(() => setElapsed(prev => prev + 1), 1000);
  };

  const formatTime = (seconds: number): string => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const requestPermissions = async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true;
    const granted = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
    ]);
    return Object.values(granted).every(v => v === PermissionsAndroid.RESULTS.GRANTED);
  };

  const doScanCycle = () => {
    stopAdvertising().catch(() => {});
    setRadioMode('scanning');
    setLog('Scanning for students...');
    addLog('--- SCAN CYCLE ---');

    manager.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
      if (error) { addLog(`Error: ${error.message}`); return; }
      if (!device || !device.serviceData) return;

      const keys = Object.keys(device.serviceData);
      for (const key of keys) {
        try {
          const decoded = atob(device.serviceData[key]);
          if (!decoded.includes('|')) continue;
          const [shortId, sessionShort] = decoded.split('|');
          if (sessionShort.substring(0, 3) !== shortSession.substring(0, 3)) continue;
          if (seenDevices.current.has(device.id)) continue;
          seenDevices.current.add(device.id);

          const roster = getRosterEntry(shortId);
          const name = roster?.name ?? 'Unknown Student';
          const admissionNumber = roster?.admissionNumber ?? shortId;

          const record: AttendanceRecord = {
            id: generateId(16),
            studentId: shortId,
            deviceId: device.id,
            sessionId,
            timestamp: new Date().toISOString(),
            synced: false,
          };
          saveAttendance(record);

          // Fire-and-forget cloud write. Local SQLite remains authoritative.
          const cloudUid = auth.currentUser?.uid;
          if (cloudUid) {
            const attendanceGenId = uuidv4();
            writeAttendanceToCloud({
              eventId: record.id,
              sessionId,
              lecturerUid: cloudUid,
              studentAdmission: roster?.admissionNumber ?? null,
              transportShortHash: shortId,
              observationTimestamp: record.timestamp,
              deviceId: record.deviceId,
              writerGeneration: attendanceGenId,
            })
              .then(() =>
                console.log('[Cloud] attendance write SUCCEEDED for', record.id),
              )
              .catch((e: any) => {
                console.warn(
                  '[Cloud] attendance write FAILED for',
                  record.id,
                  '— code:',
                  e?.code,
                  '— message:',
                  e?.message,
                );
              });
          } else {
            console.warn('[Cloud] attendance skipped: no auth uid');
          }

          const resolved: ResolvedStudent = {
            id: record.id,
            shortId,
            name,
            admissionNumber,
            timestamp: record.timestamp,
          };

          setStudents(prev => {
            const updated = [...prev, resolved];
            updateSession(sessionId, {
              attendanceCount: updated.length,
              status: 'broadcasting',
            });
            return updated;
          });

          addLog(`✓ ${name}`);
        } catch {}
      }
    });

    setTimeout(() => {
      manager.stopDeviceScan();
      setRadioMode('advertising');
      setLog('Broadcasting — students can scan');
      startAdvertising(sessionId, courseCode, lecturerId).catch(() => {});
    }, 10000);
  };

  const startSession = async () => {
    try {
      const permOk = await requestPermissions();
      if (!permOk) { Alert.alert('Permissions Required', 'Bluetooth permissions needed.'); router.back(); return; }
      const state = await checkBluetoothState();
      if (state !== State.PoweredOn) {
        Alert.alert('Bluetooth Off', 'Please turn on Bluetooth.', [{ text: 'OK', onPress: () => router.back() }]);
        return;
      }
      await startAdvertising(sessionId, courseCode, lecturerId);
      setStatus('broadcasting');
      setLog('Broadcasting — students can scan');
      addLog('Session started');
      cycleRef.current = setInterval(doScanCycle, 20000);
    } catch (e: any) {
      addLog(`Error: ${e.message}`);
      setStatus('broadcasting');
    }
  };

  const handleManualAdd = (entry: RosterEntry) => {
    if (students.some((s) => s.shortId === entry.shortId)) {
      Alert.alert('Already Present', `${entry.name} is already marked present.`);
      return;
    }

    const record: AttendanceRecord = {
      id: generateId(16),
      studentId: entry.shortId,
      deviceId: 'MANUAL',
      sessionId,
      timestamp: new Date().toISOString(),
      synced: false,
    };
    saveAttendance(record);

    const resolved: ResolvedStudent = {
      id: record.id,
      shortId: entry.shortId,
      name: entry.name,
      admissionNumber: entry.admissionNumber,
      timestamp: record.timestamp,
    };

    setStudents((prev) => {
      const updated = [...prev, resolved];
      updateSession(sessionId, {
        attendanceCount: updated.length,
        status: 'broadcasting',
      });
      return updated;
    });

    addLog(`✓ ${entry.name} (manual)`);

    const cloudUid = auth.currentUser?.uid;
    if (cloudUid) {
      writeAttendanceToCloud({
        eventId: record.id,
        sessionId,
        lecturerUid: cloudUid,
        studentAdmission: entry.admissionNumber,
        transportShortHash: entry.shortId,
        observationTimestamp: record.timestamp,
        deviceId: 'MANUAL',
        writerGeneration: uuidv4(),
        source: 'MANUAL',
      })
        .then(() => console.log('[Cloud] manual attendance SUCCEEDED for', record.id))
        .catch((e: any) =>
          console.warn('[Cloud] manual attendance FAILED for', record.id, '— code:', e?.code, '— message:', e?.message),
        );
    }

    setShowManualModal(false);
    setManualSearch('');
  };

  const handleStop = () => {
    Alert.alert('Stop Session', 'End this attendance session?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop', style: 'destructive', onPress: stopSession },
    ]);
  };

  const stopSession = async () => {
    cleanup();
    const endTimeIso = new Date().toISOString();
    const newRevision = localRevisionRef.current + 1;
    localRevisionRef.current = newRevision;

    updateSession(sessionId, {
      status: 'stopped',
      endTime: endTimeIso,
      attendanceCount: students.length,
      localRevision: newRevision,
    });

    const uid = auth.currentUser?.uid;
    if (uid && writerGenerationRef.current) {
      updateSessionInCloud(sessionId, {
        endTime: endTimeIso,
        status: 'ended',
        attendanceCount: students.length,
        localRevision: newRevision,
      }).catch((e: any) =>
        console.warn('[Cloud] session update failed:', e?.message),
      );
    }
    setStatus('stopped');
  };

  const cleanup = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (cycleRef.current) clearInterval(cycleRef.current);
    stopAdvertising().catch(() => {});
    try { manager.stopDeviceScan(); } catch {}
  };

  const manualRosterFiltered = manualRoster.filter((r) => {
    const q = manualSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.admissionNumber.toLowerCase().includes(q)
    );
  });

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor={Colors.primary} barStyle="light-content" />

      <Modal
        visible={showManualModal}
        transparent
        animationType="slide"
        onRequestClose={() => { setShowManualModal(false); setManualSearch(''); }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Add Student Manually</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Search name or admission number"
              placeholderTextColor={Colors.textSecondary}
              value={manualSearch}
              onChangeText={setManualSearch}
              autoFocus
            />
            <FlatList
              data={manualRosterFiltered}
              keyExtractor={(item) => item.shortId}
              style={{ maxHeight: 320 }}
              ListEmptyComponent={
                <Text style={styles.modalEmpty}>
                  {manualRoster.length === 0
                    ? 'No roster loaded for this course. Sync from the Roster tab first.'
                    : 'No students match your search.'}
                </Text>
              }
              renderItem={({ item }) => {
                const already = students.some((s) => s.shortId === item.shortId);
                return (
                  <TouchableOpacity
                    style={styles.manualRow}
                    onPress={() => handleManualAdd(item)}
                    disabled={already}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.manualName, already && { color: Colors.textSecondary }]}>
                        {item.name}
                      </Text>
                      <Text style={styles.manualAdm}>{item.admissionNumber}</Text>
                    </View>
                    {already && <Text style={styles.presentTag}>Present</Text>}
                  </TouchableOpacity>
                );
              }}
            />
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={() => { setShowManualModal(false); setManualSearch(''); }}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>{courseCode}</Text>
            <Text style={styles.headerSub}>Lecturer: {lecturerId}</Text>
          </View>
          <View style={styles.timerBox}>
            <Text style={styles.timerText}>{formatTime(elapsed)}</Text>
            <Text style={styles.timerLabel}>
              {status === 'stopped' ? 'Ended' : radioMode === 'scanning' ? '🔍 Scanning' : '📡 Live'}
            </Text>
          </View>
        </View>
        <Text style={styles.sessionId}>Session: {sessionId}</Text>
      </View>

      {/* Status */}
      <View style={styles.statusCard}>
        <View style={[
          styles.statusDot,
          { backgroundColor: status === 'stopped' ? Colors.danger : radioMode === 'scanning' ? Colors.warning : Colors.success }
        ]} />
        <Text style={styles.statusText}>
          {status === 'stopped' ? 'Session Ended' : log}
        </Text>
      </View>

      {/* Count */}
      <View style={styles.countRow}>
        <View style={styles.countBox}>
          <Text style={styles.countNumber}>{students.length}</Text>
          <Text style={styles.countLabel}>Present</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={[styles.debugToggle, { backgroundColor: Colors.primary }]}
            onPress={() => setShowManualModal(true)}
          >
            <Text style={[styles.debugToggleText, { color: Colors.surface }]}>
              + Add Manually
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.debugToggle}
            onPress={() => setShowDebug(d => !d)}
          >
            <Text style={styles.debugToggleText}>
              {showDebug ? 'Hide Log' : 'Show Log'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Debug log — collapsible */}
      {showDebug && (
        <ScrollView style={styles.debugBox}>
          {[...debugLines].reverse().map((entry, i) => (
            <Text key={i} style={[
              styles.debugText,
              { color: entry.includes('✓') ? '#00ff00' : entry.includes('Error') ? '#ff4444' : '#aaffaa' }
            ]}>
              {entry}
            </Text>
          ))}
        </ScrollView>
      )}

      {/* Student List */}
      <FlatList
        data={students}
        keyExtractor={item => item.id}
        style={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {status === 'broadcasting' ? 'Waiting for students to scan...' : 'No students checked in'}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.row}>
            <View style={styles.rowIndex}>
              <Text style={styles.rowIndexText}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowName}>{item.name}</Text>
              <Text style={styles.rowAdm}>{item.admissionNumber}</Text>
            </View>
            <View style={styles.rowRight}>
              <View style={styles.presentBadge}>
                <Text style={styles.presentText}>Present</Text>
              </View>
              <Text style={styles.rowTime}>
                {new Date(item.timestamp).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
          </View>
        )}
      />

      {status === 'broadcasting' ? (
        <TouchableOpacity style={styles.stopButton} onPress={handleStop}>
          <Text style={styles.stopButtonText}>Stop Session</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={styles.doneButton} onPress={() => router.replace('/(tabs)')}>
          <Text style={styles.doneButtonText}>Back to Home</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.background },
  header:           { backgroundColor: Colors.primary, padding: 20, paddingTop: 40 },
  headerRow:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerTitle:      { fontSize: 26, fontWeight: '800', color: Colors.surface },
  headerSub:        { fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 2 },
  sessionId:        { fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 6, fontFamily: 'monospace' },
  timerBox:         { alignItems: 'flex-end' },
  timerText:        { fontSize: 22, fontWeight: '700', color: Colors.surface },
  timerLabel:       { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  statusCard:       { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, marginHorizontal: 16, marginTop: 12, borderRadius: 10, padding: 12, gap: 10, elevation: 2 },
  statusDot:        { width: 10, height: 10, borderRadius: 5 },
  statusText:       { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  countRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  countBox:         { alignItems: 'center', flexDirection: 'row', gap: 8 },
  countNumber:      { fontSize: 40, fontWeight: '800', color: Colors.primary },
  countLabel:       { fontSize: 14, color: Colors.textSecondary },
  debugToggle:      { backgroundColor: Colors.border, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  debugToggleText:  { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  debugBox:         { maxHeight: 120, marginHorizontal: 16, backgroundColor: '#1a1a1a', borderRadius: 8, padding: 8, marginBottom: 8 },
  debugText:        { fontSize: 10, fontFamily: 'monospace', marginBottom: 1 },
  list:             { flex: 1, paddingHorizontal: 16 },
  emptyBox:         { alignItems: 'center', paddingVertical: 40 },
  emptyText:        { fontSize: 15, color: Colors.textSecondary },
  row:              { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 10, padding: 12, marginBottom: 8, gap: 10, elevation: 1 },
  rowIndex:         { width: 30, height: 30, borderRadius: 15, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  rowIndexText:     { color: Colors.surface, fontSize: 12, fontWeight: '700' },
  rowName:          { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  rowAdm:           { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  rowRight:         { alignItems: 'flex-end', gap: 4 },
  presentBadge:     { backgroundColor: Colors.success, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  presentText:      { fontSize: 11, fontWeight: '700', color: Colors.surface },
  rowTime:          { fontSize: 11, color: Colors.textSecondary },
  stopButton:       { margin: 16, backgroundColor: Colors.danger, borderRadius: 10, padding: 16, alignItems: 'center' },
  stopButtonText:   { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  doneButton:       { margin: 16, backgroundColor: Colors.primary, borderRadius: 10, padding: 16, alignItems: 'center' },
  doneButtonText:   { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  modalOverlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalBox:         { backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 10 },
  modalTitle:       { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  searchInput:      { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, fontSize: 14, color: Colors.textPrimary },
  modalEmpty:       { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', paddingVertical: 20 },
  manualRow:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border },
  manualName:       { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  manualAdm:        { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  presentTag:       { fontSize: 12, color: Colors.success, fontWeight: '700' },
  cancelBtn:        { padding: 12, alignItems: 'center' },
  cancelBtnText:    { color: Colors.textSecondary, fontSize: 14 },
});
