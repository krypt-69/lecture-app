import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from '@react-native-firebase/auth';
import { auth } from '../services/firebase';
import { Colors } from '../constants/colors';

export default function LoginScreen() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const validate = (): boolean => {
    if (!email.trim() || !password) {
      setError('Enter email and password.');
      return false;
    }
    return true;
  };

  const handleSignIn = async () => {
    if (!validate()) return;
    setLoading(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (e: any) {
      setError(e?.message ?? 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (!validate()) return;
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (e: any) {
      setError(e?.message ?? 'Sign-up failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>Lecturer App</Text>
          <Text style={styles.subtitle}>Sign in to take attendance</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            placeholder="you@university.ac.ke"
            placeholderTextColor={Colors.textSecondary}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoCorrect={false}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="At least 6 characters"
            placeholderTextColor={Colors.textSecondary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSignIn}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={Colors.surface} />
              : <Text style={styles.buttonText}>Sign In</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.buttonOutline, loading && styles.buttonDisabled]}
            onPress={handleSignUp}
            disabled={loading}
          >
            <Text style={styles.buttonOutlineText}>Create Account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.background },
  scroll:           { flexGrow: 1, justifyContent: 'center', padding: 20 },
  header:           { alignItems: 'center', marginBottom: 24 },
  title:            { fontSize: 28, fontWeight: '800', color: Colors.primary },
  subtitle:         { fontSize: 14, color: Colors.textSecondary, marginTop: 4 },
  card:             { backgroundColor: Colors.surface, borderRadius: 12, padding: 20, gap: 10, elevation: 2 },
  label:            { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  input:            { borderWidth: 1, borderColor: Colors.border, borderRadius: 8, padding: 12, fontSize: 15, color: Colors.textPrimary, backgroundColor: Colors.background },
  error:            { color: Colors.danger, fontSize: 13, marginTop: 4 },
  button:           { backgroundColor: Colors.primary, borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 6 },
  buttonDisabled:   { opacity: 0.6 },
  buttonText:       { color: Colors.surface, fontSize: 16, fontWeight: '700' },
  buttonOutline:    { borderWidth: 1, borderColor: Colors.primary, borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 4 },
  buttonOutlineText:{ color: Colors.primary, fontSize: 16, fontWeight: '700' },
});
