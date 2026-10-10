import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert, ScrollView } from 'react-native';
import { useState, useEffect } from 'react';
import { router } from 'expo-router';
import { Colors } from '../../constants/colors';
import { initDatabase, getAllSessions } from '../../services/storage';
import { Session } from '../../types';
import { generateSessionId } from '../../services/ble';

export default function HomeScreen() {
  const [courseCode, setCourseCode] = useState('');
  const [lecturerId, setLecturerId] = useState('');
  const [recentSessions, setRecentSessions] = useState<Session[]>([]);

  useEffect(() => {
    initDatabase();
    loadRecentSessions();
  }, []);

  const loadRecentSessions = () => {
    const sessions = getAllSessions();
    setRecentSessions(sessions.slice(0, 3));
  };

  const handleStartSession = () => {
    if (!courseCode.trim()) {
      Alert.alert('Missing Info', 'Please enter a course code.');
      return;
    }
    if (!lecturerId.trim()) {
      Alert.alert('Missing Info', 'Please enter your lecturer ID.');
      return;
    }

    const sessionId = generateSessionId();

    router.push({
      pathname: '/session',
      params: {
        sessionId,
        courseCode: courseCode.trim().toUpperCase(),
        lecturerId: lecturerId.trim().toUpperCase(),
      },
    });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.welcomeBox}>
        <Text style={styles.welcomeTitle}>Welcome</Text>
        <Text style={styles.welcomeSubtitle}>
          Start a session to take attendance using Bluetooth
        </Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>New Session</Text>
        <Text style={styles.label}>Course Code</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. CS301"
          placeholderTextColor={Colors.textSecondary}
          value={courseCode}
          onChangeText={setCourseCode}
          autoCapitalize="characters"
        />
        <Text style={styles.label}>Lecturer ID</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. LEC001"
          placeholderTextColor={Colors.textSecondary}
          value={lecturerId}
          onChangeText={setLecturerId}
          autoCapitalize="characters"
        />
        <TouchableOpacity style={styles.startButton} onPress={handleStartSession}>
          <Text style={styles.startButtonText}>Start Attendance</Text>
        </TouchableOpacity>
      </View>
      {recentSessions.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent Sessions</Text>
          {recentSessions.map((session) => (
            <View key={session.id} style={styles.sessionRow}>
              <View>
                <Text style={styles.sessionCourse}>{session.courseCode}</Text>
                <Text style={styles.sessionMeta}>
                  {new Date(session.startTime).toLocaleDateString()} —{' '}
                  {session.attendanceCount} students
                </Text>
              </View>
              <View style={[
                styles.statusBadge,
                { backgroundColor: session.status === 'broadcasting' ? Colors.success : Colors.border }
              ]}>
                <Text style={[
                  styles.statusText,
                  { color: session.status === 'broadcasting' ? Colors.surface : Colors.textSecondary }
                ]}>
                  {session.status === 'broadcasting' ? 'Live' : 'Done'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, gap: 16 },
  welcomeBox: { backgroundColor: Colors.primary, borderRadius: 12, padding: 20 },
  welcomeTitle: { fontSize: 22, fontWeight: '700', color: Colors.surface, marginBottom: 4 },
  welcomeSubtitle: { fontSize: 14, color: 'rgba(255,255,255,0.85)', lineHeight: 20 },
  card: { backgroundColor: Colors.surface, borderRadius: 12, padding: 16, gap: 10, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  input: { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 12, fontSize: 15, color: Colors.textPrimary, backgroundColor: Colors.background },
  startButton: { backgroundColor: Colors.primary, borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 4 },
  startButtonText: { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  sessionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: Colors.border },
  sessionCourse: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  sessionMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '600' },
});
