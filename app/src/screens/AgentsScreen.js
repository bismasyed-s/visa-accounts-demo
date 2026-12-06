import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { api } from '../api';
import { Card, Empty, ErrorView, Field, FormModal, Header, Loading, s, useLoad } from '../components';
import { pkr } from '../format';
import { colors } from '../theme';

export default function AgentsScreen() {
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() => api.get('/api/agents'), []);
  const [agent, setAgent] = useState(null); // {} = new
  const total = (data || []).reduce((sum, a) => sum + a.total_sales, 0);

  function remove(a) {
    Alert.alert('Delete agent?', a.name, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.del(`/api/agents/${a.id}`); reload(); } catch (e) { Alert.alert('Could not delete', e.message); }
      } },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <Header title="Agents" subtitle={data ? `All-time sales ${pkr(total)}` : ' '} />
      {loading && !data ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : (
        <FlatList
          data={data}
          keyExtractor={(a) => String(a.id)}
          contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.navy]} />}
          ListEmptyComponent={<Empty text="No agents yet. Tap + Add agent." />}
          ListFooterComponent={data && data.length ? <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Tap to edit, press and hold to delete.</Text> : null}
          renderItem={({ item: a, index }) => (
            <Card onPress={() => setAgent(a)} onLongPress={() => remove(a)}
              style={index === 0 && a.total_sales > 0 ? { borderLeftWidth: 5, borderLeftColor: colors.gold } : null}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.title}>{index === 0 && a.total_sales > 0 ? '★ ' : ''}{a.name}</Text>
                <Text style={[s.title, { color: colors.navy }]}>{pkr(a.total_sales)}</Text>
              </View>
              <Text style={{ color: colors.muted, marginTop: 4 }}>
                {a.clients_count} client{a.clients_count === 1 ? '' : 's'} · {a.phone || 'No phone'}
              </Text>
            </Card>
          )}
        />
      )}
      <Pressable style={s.fab} onPress={() => setAgent({})}><Text style={s.fabText}>+ Add agent</Text></Pressable>
      <AgentForm agent={agent} onClose={() => setAgent(null)} onSaved={() => { setAgent(null); reload(); }} />
    </View>
  );
}

function AgentForm({ agent, onClose, onSaved }) {
  const visible = agent !== null;
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(agent.name || ''); setPhone(agent.phone || ''); setError('');
  }, [agent]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (!name.trim()) return setError('Please enter the agent name.');
    setSaving(true);
    try {
      if (agent.id) await api.put(`/api/agents/${agent.id}`, { name, phone });
      else await api.post('/api/agents', { name, phone });
      onSaved();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  return (
    <FormModal visible={visible} title={agent && agent.id ? 'Edit agent' : 'New agent'} onClose={onClose} onSave={save} saving={saving} error={error}>
      <Field label="Agent name" value={name} onChangeText={setName} placeholder="e.g. Usman Tariq" />
      <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="0300-1234567" />
    </FormModal>
  );
}
