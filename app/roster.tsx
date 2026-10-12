import {
  View, Text, StyleSheet, TouchableOpacity,
  TextInput, Alert, ScrollView, FlatList, Modal
} from 'react-native';
import { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Colors } from '../constants/colors';
import {
  getRosterByCourse, importRoster, seedTestRoster,
  clearRoster, RosterEntry
} from '../services/storage';
import { generateStudentId } from '../utils/studentId';
import { pullRosterForCourse } from '../services/cloudSync';

export default function RosterScreen() {
  const [roster, setRoster]           = useState<RosterEntry[]>([]);
  const [courseCode, setCourseCode]   = useState('CS301');
  const [pasteModal, setPasteModal]   = useState(false);
  const [addModal, setAddModal]       = useState(false);
  const [pasteText, setPasteText]     = useState('');
  const [newAdm, setNewAdm]           = useState('');
  const [newName, setNewName]         = useState('');
  const [newCourse, setNewCourse]     = useState('CS301');
  const [parsePreview, setParsePreview] = useState<{admission: string, name: string}[]>([]);
  const [syncing, setSyncing]               = useState(false);

  useFocusEffect(
    useCallback(() => { loadRoster(); }, [courseCode])
  );

  const loadRoster = () => {
    const data = getRosterByCourse(courseCode);
    setRoster(data);
  };

  const handlePastePreview = (text: string) => {
    setPasteText(text);
    const lines = text.trim().split('\n').filter(l => l.trim());
    const parsed = lines.map(line => {
      const parts = line.split(',');
      return {
        admission: parts[0]?.trim() ?? '',
        name: parts[1]?.trim() ?? 'Unknown',
      };
    }).filter(p => p.admission.length > 0);
    setParsePreview(parsed);
  };

  const handleImportPaste = () => {
    if (parsePreview.length === 0) {
      Alert.alert('No Data', 'No valid entries found. Format: AdmissionNumber,Name');
      return;
    }
    const entries = parsePreview.map(p => ({
      admissionNumber: p.admission,
      name: p.name,
      courseCode: newCourse,
    }));
    importRoster(entries);
    setPasteModal(false);
    setPasteText('');
    setParsePreview([]);
    setCourseCode(newCourse);
    loadRoster();
    Alert.alert('Success', `${entries.length} students imported for ${newCourse}`);
  };

  const handleAddSingle = () => {
    if (!newAdm.trim() || !newName.trim()) {
      Alert.alert('Missing Info', 'Please enter both admission number and name.');
      return;
    }
    importRoster([{
      admissionNumber: newAdm.trim().toUpperCase(),
      name: newName.trim(),
      courseCode: newCourse,
    }]);
    setNewAdm('');
    setNewName('');
    setAddModal(false);
    loadRoster();
  };

  const handleSeedTest = () => {
    Alert.alert(
      'Load Test Data',
      'This will add 5 test students for CS301. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Load',
          onPress: () => {
            seedTestRoster('CS301');
            setCourseCode('CS301');
            loadRoster();
          }
        }
      ]
    );
  };

  const handleSyncCloud = async () => {
    if (!courseCode.trim()) {
      Alert.alert('Missing Info', 'Please enter a course code.');
      return;
    }
    setSyncing(true);
    try {
      const count = await pullRosterForCourse(courseCode);
      loadRoster();
      Alert.alert('Success', `${count} students synced from cloud for ${courseCode.toUpperCase()}`);
    } catch (e: any) {
      Alert.alert('Sync Failed', e?.message ?? 'Could not sync from cloud.');
    } finally {
      setSyncing(false);
    }
  };

  const handleClearRoster = () => {
    Alert.alert(
      'Clear Roster',
      `Remove all students for ${courseCode}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: () => {
            clearRoster(courseCode);
            loadRoster();
          }
        }
      ]
    );
  };

  return (
    <View style={styles.container}>

      {/* Paste Modal */}
      <Modal visible={pasteModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Paste Student List</Text>
            <Text style={styles.modalSub}>
              One student per line: AdmissionNumber,Name
            </Text>
            <Text style={styles.modalSub}>
              Example: I132/G/13677/24,Kennedy Kihiu
            </Text>

            <TextInput
              style={styles.courseInput}
              placeholder="Course Code"
              value={newCourse}
              onChangeText={setNewCourse}
              autoCapitalize="characters"
            />

            <TextInput
              style={styles.pasteInput}
              placeholder={`I132/G/13677/24,Kennedy Kihiu\nI132/G/13678/24,Alice Wanjiru`}
              placeholderTextColor={Colors.textSecondary}
              value={pasteText}
              onChangeText={handlePastePreview}
              multiline
              autoFocus
            />

            {parsePreview.length > 0 && (
              <View style={styles.previewBox}>
                <Text style={styles.previewTitle}>
                  Preview — {parsePreview.length} students:
                </Text>
                {parsePreview.slice(0, 3).map((p, i) => (
                  <Text key={i} style={styles.previewLine}>
                    • {p.name} — {generateStudentId(p.admission)}
                  </Text>
                ))}
                {parsePreview.length > 3 && (
                  <Text style={styles.previewLine}>
                    ...and {parsePreview.length - 3} more
                  </Text>
                )}
              </View>
            )}

            <TouchableOpacity style={styles.importBtn} onPress={handleImportPaste}>
              <Text style={styles.importBtnText}>
                Import {parsePreview.length} Students
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => { setPasteModal(false); setPasteText(''); setParsePreview([]); }}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Add Single Modal */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Add Student</Text>

            <TextInput
              style={styles.courseInput}
              placeholder="Course Code"
              value={newCourse}
              onChangeText={setNewCourse}
              autoCapitalize="characters"
            />
            <TextInput
              style={styles.courseInput}
              placeholder="Admission Number e.g. I132/G/13677/24"
              placeholderTextColor={Colors.textSecondary}
              value={newAdm}
              onChangeText={setNewAdm}
              autoCapitalize="characters"
              autoFocus
            />
            <TextInput
              style={styles.courseInput}
              placeholder="Full Name"
              placeholderTextColor={Colors.textSecondary}
              value={newName}
              onChangeText={setNewName}
            />

            {newAdm.length > 3 && (
              <Text style={styles.previewLine}>
                Generated ID: {generateStudentId(newAdm.toUpperCase())}
              </Text>
            )}

            <TouchableOpacity style={styles.importBtn} onPress={handleAddSingle}>
              <Text style={styles.importBtnText}>Add Student</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setAddModal(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TextInput
            style={styles.courseFilter}
            value={courseCode}
            onChangeText={setCourseCode}
            placeholder="Course"
            autoCapitalize="characters"
            onEndEditing={loadRoster}
          />
          <Text style={styles.count}>{roster.length} students</Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: Colors.warning }]}
            onPress={handleSyncCloud}
            disabled={syncing}
          >
            <Text style={styles.actionBtnText}>{syncing ? 'Syncing...' : 'Sync Cloud'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => { setNewCourse(courseCode); setPasteModal(true); }}>
            <Text style={styles.actionBtnText}>Paste CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} onPress={() => { setNewCourse(courseCode); setAddModal(true); }}>
            <Text style={styles.actionBtnText}>Add One</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: Colors.success }]} onPress={handleSeedTest}>
            <Text style={styles.actionBtnText}>Test Data</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: Colors.danger }]} onPress={handleClearRoster}>
            <Text style={styles.actionBtnText}>Clear</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Roster List */}
      <FlatList
        data={roster}
        keyExtractor={item => item.shortId}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No Students</Text>
            <Text style={styles.emptyText}>
              Paste a CSV list or add students one by one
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
            <View style={styles.idBadge}>
              <Text style={styles.idBadgeText}>{item.shortId}</Text>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: Colors.background },
  header:         { backgroundColor: Colors.surface, padding: 16, elevation: 2, gap: 10 },
  headerRow:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  courseFilter:   { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, borderBottomWidth: 2, borderBottomColor: Colors.primary, paddingBottom: 4, minWidth: 80 },
  count:          { fontSize: 13, color: Colors.textSecondary },
  actions:        { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionBtn:      { backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  actionBtnText:  { color: Colors.surface, fontSize: 12, fontWeight: '700' },
  list:           { padding: 16, gap: 10 },
  emptyBox:       { alignItems: 'center', paddingTop: 60 },
  emptyTitle:     { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  emptyText:      { fontSize: 14, color: Colors.textSecondary, marginTop: 8, textAlign: 'center' },
  row:            { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 10, padding: 12, gap: 10, elevation: 1 },
  rowIndex:       { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  rowIndexText:   { color: Colors.surface, fontSize: 12, fontWeight: '700' },
  rowName:        { fontSize: 15, fontWeight: '600', color: Colors.textPrimary },
  rowAdm:         { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  idBadge:        { backgroundColor: Colors.background, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1, borderColor: Colors.border },
  idBadgeText:    { fontSize: 11, fontFamily: 'monospace', color: Colors.primary, fontWeight: '700' },
  modalOverlay:   { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end' },
  modalBox:       { backgroundColor: Colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, gap: 12, maxHeight: '90%' },
  modalTitle:     { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  modalSub:       { fontSize: 12, color: Colors.textSecondary },
  courseInput:    { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, fontSize: 14, color: Colors.textPrimary },
  pasteInput:     { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 10, fontSize: 13, color: Colors.textPrimary, height: 150, textAlignVertical: 'top' },
  previewBox:     { backgroundColor: Colors.background, borderRadius: 8, padding: 10, gap: 4 },
  previewTitle:   { fontSize: 12, fontWeight: '700', color: Colors.textSecondary },
  previewLine:    { fontSize: 12, color: Colors.textPrimary },
  importBtn:      { backgroundColor: Colors.primary, borderRadius: 8, padding: 14, alignItems: 'center' },
  importBtnText:  { color: Colors.surface, fontSize: 15, fontWeight: '700' },
  cancelBtn:      { padding: 10, alignItems: 'center' },
  cancelBtnText:  { color: Colors.textSecondary, fontSize: 14 },
});
