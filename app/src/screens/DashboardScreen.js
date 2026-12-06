import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { Badge, Card, Empty, ErrorView, Header, Loading, MonthPicker, Row, s, useLoad } from '../components';
import { niceDate, niceMonth, pkr, thisMonth } from '../format';
import { colors } from '../theme';

export default function DashboardScreen({ navigate, onLogout }) {
  const [month, setMonth] = useState(thisMonth());
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() => api.get(`/api/dashboard?month=${month}`), [month]);

  const logout = (
    <Pressable onPress={onLogout} hitSlop={10}><Text style={{ color: colors.gold, fontWeight: '700' }}>Log out</Text></Pressable>
  );

  return (
    <View style={{ flex: 1 }}>
      <Header title="Dashboard" subtitle="Visa Accounts Demo" right={logout} />
      <ScrollView contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.navy]} />}>
        <MonthPicker value={month} onChange={setMonth} />
        {loading ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : data && (
          <>
            <View style={st.profit}>
              <Text style={st.profitLabel}>Profit in {niceMonth(data.month)}</Text>
              <Text style={[st.profitValue, data.profit < 0 && { color: '#FF8A80' }]}>{pkr(data.profit)}</Text>
              <Text style={st.profitHint}>Received {pkr(data.received)}  −  Expenses {pkr(data.expenses)}</Text>
            </View>

            <View style={st.tiles}>
              <Tile label="Received" value={pkr(data.received)} note={`${data.received_count} payments`} color={colors.green} />
              <Tile label="Expenses" value={pkr(data.expenses)} note={`${data.expenses_count} entries`} color={colors.red} />
            </View>
            <View style={st.tiles}>
              <Tile label="New sales" value={pkr(data.sales)} note={`${data.new_clients} new clients`} color={colors.navy} />
              <Tile label="Still to collect" value={pkr(data.pending_total)} note={`${data.pending_count} pending (all time)`} color={colors.orange} />
            </View>

            <Text style={s.section}>Received this month by type</Text>
            <Card>
              <Row label="Initial payments" value={pkr(data.received_by_type.Initial)} />
              <Row label="Remaining payments" value={pkr(data.received_by_type.Remaining)} />
              <Row label="Insurance payments" value={pkr(data.received_by_type.Insurance)} />
            </Card>

            <Text style={s.section}>Payments due (overdue and next 7 days)</Text>
            {data.payments_due.length === 0 ? <Card><Empty text="Nothing due. Well done!" /></Card> :
              data.payments_due.map((p) => (
                <Card key={p.id} onPress={() => navigate('ClientDetails', { id: p.client_id })}>
                  <View style={st.between}>
                    <Text style={s.title}>{p.client_name}</Text>
                    <Text style={[s.title, { color: colors.navy }]}>{pkr(p.amount)}</Text>
                  </View>
                  <View style={[st.between, { marginTop: 6 }]}>
                    <Text style={{ color: colors.muted }}>{p.type} · due {niceDate(p.due_date)}</Text>
                    {p.overdue ? <Badge tone="red" text={`${p.days_late} day${p.days_late === 1 ? '' : 's'} late`} />
                      : <Badge tone="orange" text="Due soon" />}
                  </View>
                </Card>
              ))}

            <Text style={s.section}>Agent sales in {niceMonth(data.month)}</Text>
            <Card>
              {data.sales_by_agent.length === 0 ? <Empty text="No sales recorded this month." /> :
                data.sales_by_agent.map((a, i) => (
                  <Row key={a.id} label={`${i + 1}. ${a.name} (${a.clients_count})`} value={pkr(a.total_sales)} bold={i === 0} />
                ))}
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Tile({ label, value, note, color }) {
  return (
    <View style={st.tile}>
      <Text style={st.tileLabel}>{label}</Text>
      <Text style={[st.tileValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={st.tileNote}>{note}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  profit: { backgroundColor: colors.navy, borderRadius: 14, padding: 18, marginBottom: 10, borderLeftWidth: 5, borderLeftColor: colors.gold },
  profitLabel: { color: colors.goldLight, fontSize: 14 },
  profitValue: { color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 4 },
  profitHint: { color: '#B8C2DA', fontSize: 12, marginTop: 6 },
  tiles: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  tile: { flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: colors.border },
  tileLabel: { color: colors.muted, fontSize: 13 },
  tileValue: { fontSize: 18, fontWeight: '800', marginTop: 4 },
  tileNote: { color: colors.muted, fontSize: 11, marginTop: 2 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
