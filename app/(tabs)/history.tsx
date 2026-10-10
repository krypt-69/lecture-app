import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, RefreshControl, Modal, ScrollView
} from 'react-native';
import { useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Colors } from '../../constants/colors';
import {
  getAllSessions, getAttendanceBySession,
  getRosterEntry
} from '../../services/storage';
import { Session, AttendanceRecord } from '../../types';

interface ResolvedAttendance extends AttendanceRecord {
  name: string;
  admissionNumber: string;
}

export default function HistoryScreen() {
  const [sessions, setSessions]       = useState<Session[]>([]);
  const [refreshing, setRefreshing]   = useState(false);
  const [selected, setSelected]       = useState<Session | null>(null);
  const [details, setDetails]         = useState<ResolvedAttendance[]>([]);

  const loadSessions = () => {
    setSessions(getAllSessions());
  };

  useFocusEffect(useCallback(() => { loadSessions(); }, []));

  const onRefresh = () => {
    setRefreshing(true);
    loadSessions();
    setRefreshing(false);
  };

  const handleSelectSession = (session: Session) => {
    const records = getAttendanceBySession(session.id);
    const resolved: ResolvedAttendance[] = records.map(r => {
      const entry = getRosterEntry(r.studentId);
      return {
        ...r,
        name: entry?.name ?? 'Unknown Student',
        admissionNumber: entry?.admissionNumber ?? r.studentId,
      };
    });
    setDetails(resolved);
    setSelected(session);
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-KE', {
      weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
    });

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' });

  const getDuration = (start: string, end: string | null) => {
    if (!end) return 'Ongoing';
    const diff = Math.floor((new Date(end).getTime() - new Date(start).getTime()) / 1000);
    return `${Math.floor(diff / 60)}m ${diff % 60}s`;
  };

  return (
    <View style={styles.container}>

      {/* Session Detail Modal */}
      <Modal visible={!!selected} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            {selected && (
              <>
                <View style={styles.modalHeader}>
                  <View>
                    <Text style={styles.modalCourse}>{selected.courseCode}</Text>
                    <Text style={styles.modalDate}>{formatDate(selected.startTime)}</Text>
                  </View>
                  <TouchableOpacity style={styles.closeBtn} onPress={() => setSelected(null)}>
                    <Text style={styles.closeBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>

                {/* Session Stats */}
                <View style={styles.statsRow}>
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{details.length}</Text>
                    <Text style={styles.statLbl}>Present</Text>
                  </View>
                  <View style={styles.statDiv} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{formatTime(selected.startTime)}</Text>
                    <Text style={styles.statLbl}>Start</Text>
                  </View>
                  <View style={styles.statDiv} />
                  <View style={styles.stat}>
                    <Text style={styles.statNum}>{getDuration(selected.startTime, selected.endTime)}</Text>
                    <Text style={styles.statLbl}>Duration</Text>
                  </View>
                </View>

                {/* Student List */}
                <Text style={styles.listTitle}>
                  Attendance List — {formatDate(selected.startTime)}
                </Text>

                <ScrollView style={styles.detailList}>
                  {details.length === 0 ? (
                    <Text style={styles.emptyText}>No students recorded</Text>
                  ) : (
                    details.map((item, index) => (
                      <View key={item.id} style={styles.detailRow}>
                        <View style={styles.detailIndex}>
                          <Text style={styles.detailIndexText}>{index + 1}</Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.detailName}>{item.name}</Text>
                          <Text style={styles.detailAdm}>{item.admissionNumber}</Text>
                        </View>
                        <View style={styles.detailRight}>
                          <View style={styles.presentBadge}>
                            <Text style={styles.presentText}>Present</Text>
                          </View>
                          <Text style={styles.detailTime}>
                            {formatTime(item.timestamp)}
                          </Text>
                        </View>
                      </View>
                    ))
                  )}
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Sessions List */}
      <FlatList
        data={sessions}
        keyExtractor={item => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={styles.content}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Sessions Yet</Text>
            <Text style={styles.emptySubtitle}>Start a session from the Home tab</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => handleSelectSession(item)}
            activeOpacity={0.8}
          >
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.courseCode}>{item.courseCode}</Text>
                <Text style={styles.sessionDate}>{formatDate(item.startTime)}</Text>
              </View>
              <View style={[
                styles.badge,
                { backgroundColor: item.status === 'broadcasting' ? Colors.success : Colors.border }
              ]}>
                <Text style={[
                  styles.badgeText,
                  { color: item.status === 'broadcasting' ? Colors.surface : Colors.textSecondary }
                ]}>
                  {item.status === 'broadcasting' ? 'Live' : 'Done'}
                </Text>
              </View>
            </View>

            <View style={styles.cardStats}>
              <View style={styles.stat}>
                <Text style={styles.statNum}>{item.attendanceCount}</Text>
                <Text style={styles.statLbl}>Students</Text>
              </View>
              <View style={styles.statDiv} />
              <View style={styles.stat}>
                <Text style={styles.statNum}>{formatTime(item.startTime)}</Text>
                <Text style={styles.statLbl}>Start</Text>
              </View>
              <View style={styles.statDiv} />
              <View style={styles.stat}>
                <Text style={styles.statNum}>{getDuration(item.startTime, item.endTime)}</Text>
                <Text style={styles.statLbl}>Duration</Text>
              </View>
            </View>

            <Text style={styles.tapHint}>Tap to view attendance list →</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.background },
  content:          { padding: 16, gap: 12 },
  emptyBox:         { alignItems: 'center', paddingTop: 80 },
  emptyTitle:       { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  emptySubtitle:    { fontSize: 14, color: Colors.textSecondary, marginTop: 8 },
  card:             { backgroundColor: Colors.surface, borderRadius: 12, padding: 16, elevation: 2, gap: 12 },
  cardTop:          { flexDirection: 'row', alignItems: 'flex-start' },
  courseCode:       { fontSize: 20, fontWeight: '800', color: Colors.textPrimary },
  sessionDate:      { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  badge:            { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText:        { fontSize: 12, fontWeight: '600' },
  cardStats:        { flexDirection: 'row', borderTopWidth: 1, borderTopColor: Colors.border, paddingTop: 12 },
  tapHint:          { fontSize: 11, color: Colors.primary, textAlign: 'right' },
  stat:             { flex: 1, alignItems: 'center' },
  statNum:          { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  statLbl:          { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  statDiv:          { width: 1, height: 30, backgroundColor: Colors.border },
  modalOverlay:     { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end' },
  modalBox:         { backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: '85%' },
  modalHeader:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  modalCourse:      { fontSize: 22, fontWeight: '800', color: Colors.textPrimary },
  modalDate:        { fontSize: 13, color: Colors.textSecondary, marginTop: 2 },
  closeBtn:         { width: 32, height: 32, borderRadius: 16, backgroundColor: Colors.border, alignItems: 'center', justifyContent: 'center' },
  closeBtnText:     { fontSize: 14, color: Colors.textSecondary, fontWeight: '700' },
  statsRow:         { flexDirection: 'row', backgroundColor: Colors.background, borderRadius: 10, padding: 12, marginBottom: 16 },
  listTitle:        { fontSize: 13, fontWeight: '700', color: Colors.textSecondary, marginBottom: 10 },
  detailList:       { maxHeight: 400 },
  emptyText:        { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', paddingVertical: 20 },
  detailRow:        { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 10 },
  detailIndex:      { width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  detailIndexText:  { color: Colors.surface, fontSize: 11, fontWeight: '700' },
  detailName:       { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  detailAdm:        { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  detailRight:      { alignItems: 'flex-end', gap: 4 },
  presentBadge:     { backgroundColor: Colors.success, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  presentText:      { fontSize: 10, fontWeight: '700', color: Colors.surface },
  detailTime:       { fontSize: 11, color: Colors.textSecondary },
});
