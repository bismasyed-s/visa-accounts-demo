import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { loadToken, saveToken, setLogoutHandler } from './src/api';
import { colors } from './src/theme';
import LoginScreen from './src/screens/LoginScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import ClientsScreen from './src/screens/ClientsScreen';
import ClientDetailsScreen from './src/screens/ClientDetailsScreen';
import AgentsScreen from './src/screens/AgentsScreen';
import ExpensesScreen from './src/screens/ExpensesScreen';

const TABS = [
  { name: 'Dashboard', icon: '◧' },
  { name: 'Clients', icon: '☰' },
  { name: 'Agents', icon: '★' },
  { name: 'Expenses', icon: '₨' },
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [tab, setTab] = useState('Dashboard');
  const [stack, setStack] = useState([]); // screens opened on top of a tab, e.g. ClientDetails

  useEffect(() => {
    setLogoutHandler(() => { setLoggedIn(false); setStack([]); });
    loadToken().then((t) => { setLoggedIn(!!t); setReady(true); });
  }, []);

  // Android back button: close the top screen, then go to Dashboard
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { setStack((st) => st.slice(0, -1)); return true; }
      if (loggedIn && tab !== 'Dashboard') { setTab('Dashboard'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [stack, tab, loggedIn]);

  const navigate = (name, params) => setStack((st) => [...st, { name, params }]);
  const goBack = () => setStack((st) => st.slice(0, -1));
  const logout = async () => { await saveToken(null); setStack([]); setTab('Dashboard'); setLoggedIn(false); };

  let content;
  if (!ready) {
    content = <View style={st.center}><ActivityIndicator size="large" color={colors.gold} /></View>;
  } else if (!loggedIn) {
    content = <LoginScreen onLogin={() => setLoggedIn(true)} />;
  } else {
    const top = stack[stack.length - 1];
    let screen;
    if (top && top.name === 'ClientDetails') {
      screen = <ClientDetailsScreen key={`${stack.length}-${top.params.id}`} params={top.params} goBack={goBack} />;
    } else if (tab === 'Dashboard') screen = <DashboardScreen navigate={navigate} onLogout={logout} />;
    else if (tab === 'Clients') screen = <ClientsScreen navigate={navigate} />;
    else if (tab === 'Agents') screen = <AgentsScreen />;
    else screen = <ExpensesScreen />;

    content = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: colors.bg }}>{screen}</View>
        <View style={st.tabs}>
          {TABS.map((t) => {
            const on = t.name === tab && !top;
            return (
              <Pressable key={t.name} style={st.tab} onPress={() => { setStack([]); setTab(t.name); }}>
                <Text style={[st.tabIcon, on && { color: colors.gold }]}>{t.icon}</Text>
                <Text style={[st.tabText, on && { color: colors.gold, fontWeight: '700' }]}>{t.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.navy }} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        {content}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.navy },
  tabs: { flexDirection: 'row', backgroundColor: colors.navy, borderTopWidth: 2, borderTopColor: colors.gold, paddingVertical: 6 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  tabIcon: { color: '#B8C2DA', fontSize: 18 },
  tabText: { color: '#B8C2DA', fontSize: 12, marginTop: 2 },
});
