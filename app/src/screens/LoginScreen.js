import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { api, saveToken } from '../api';
import { Button, Field } from '../components';
import { colors } from '../theme';

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function login() {
    if (!email.trim() || !password) return setError('Please enter your email and password.');
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/api/auth/login', { email: email.trim(), password });
      await saveToken(res.token);
      onLogin(res.user);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={st.wrap}>
      <View style={st.top}>
        <View style={st.logo}><Text style={st.logoText}>VA</Text></View>
        <Text style={st.title}>Visa Accounts</Text>
        <Text style={st.sub}>Payments, agents and profit in one place</Text>
      </View>
      <View style={st.form}>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none"
          keyboardType="email-address" placeholder="owner@demo.com" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
          placeholder="Password" onSubmitEditing={login} />
        {error ? <Text style={st.error}>{error}</Text> : null}
        <Button title="Log in" kind="gold" onPress={login} loading={loading} style={{ marginTop: 6 }} />
        {loading ? <Text style={st.hint}>The first login after a break can take up to a minute while the server wakes up.</Text> : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.navy, justifyContent: 'center', padding: 24 },
  top: { alignItems: 'center', marginBottom: 28 },
  logo: { width: 76, height: 76, borderRadius: 38, borderWidth: 3, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: colors.gold, fontSize: 28, fontWeight: '800' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: 14 },
  sub: { color: colors.goldLight, marginTop: 4 },
  form: { backgroundColor: colors.bg, borderRadius: 16, padding: 18 },
  error: { color: colors.red, marginBottom: 8 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 10, textAlign: 'center' },
});
