import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { api } from '../api';
import { Badge, Card, Empty, ErrorView, Header, Loading, s, useLoad } from '../components';
import { pkr } from '../format';
import { colors } from '../theme';
import ClientForm from './ClientForm';

export default function ClientsScreen({ navigate }) {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  // Wait until the user stops typing before searching
  useEffect(() => { const t = setTimeout(() => setQuery(search.trim()), 400); return () => clearTimeout(t); }, [search]);

  const { data, loading, refreshing, error, reload, refresh } =
    useLoad(() => api.get(`/api/clients${query ? `?search=${encodeURIComponent(query)}` : ''}`), [query]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Clients" subtitle={data ? `${data.length} client${data.length === 1 ? '' : 's'}` : ' '} />
      <View style={{ padding: 14, paddingBottom: 0 }}>
        <TextInput style={s.input} value={search} onChangeText={setSearch}
          placeholder="Search by name, phone, visa or agent" placeholderTextColor="#9AA3B5" />
      </View>
      {loading && !data ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : (
        <FlatList
          data={data || []}
          keyExtractor={(c) => String(c.id)}
          contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.navy]} />}
          ListEmptyComponent={<Empty text={query ? 'No client matches your search.' : 'No clients yet. Tap + Add client.'} />}
          renderItem={({ item: c }) => (
            <Card onPress={() => navigate('ClientDetails', { id: c.id })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.title}>{c.name}</Text>
                {c.balance <= 0 ? <Badge tone="green" text="Fully paid" /> : <Badge tone="orange" text={`Due ${pkr(c.balance)}`} />}
              </View>
              <Text style={{ color: colors.muted, marginTop: 4 }}>
                {c.visa_type} · {c.agent_name || 'No agent'}
              </Text>
              <Text style={{ color: colors.muted, marginTop: 2, fontSize: 13 }}>
                Fee {pkr(c.total_fee)} · Received {pkr(c.received)}
              </Text>
            </Card>
          )}
        />
      )}
      <Pressable style={s.fab} onPress={() => setAdding(true)}><Text style={s.fabText}>+ Add client</Text></Pressable>
      <ClientForm visible={adding} client={null} onClose={() => setAdding(false)}
        onSaved={(c) => { setAdding(false); navigate('ClientDetails', { id: c.id }); }} />
    </View>
  );
}
