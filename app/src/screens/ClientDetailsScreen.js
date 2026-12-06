import React, { useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, Text, View } from 'react-native';
import { api } from '../api';
import { Badge, Button, Card, Choice, Empty, ErrorView, Field, FormModal, Header, Loading, Row, s, useLoad } from '../components';
import { isValidDate, niceDate, pkr, todayISO } from '../format';
import { colors } from '../theme';
import ClientForm from './ClientForm';

const TYPES = ['Initial', 'Remaining', 'Insurance'];

export default function ClientDetailsScreen({ params, goBack }) {
  const { data: c, loading, refreshing, error, reload, refresh } = useLoad(() => api.get(`/api/clients/${params.id}`), [params.id]);
  const [editing, setEditing] = useState(false);
  const [payment, setPayment] = useState(null); // {} for new, or the payment to edit
  const [busy, setBusy] = useState(null);

  async function markReceived(p) {
    setBusy(p.id);
    try { await api.patch(`/api/payments/${p.id}/receive`, { received_date: todayISO() }); reload(); }
    catch (e) { Alert.alert('Could not update', e.message); }
    finally { setBusy(null); }
  }

  function confirm(title, message, action) {
    Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: action }]);
  }

  const deleteClient = () => confirm('Delete client?', `${c.name} and all their payments will be deleted.`, async () => {
    try { await api.del(`/api/clients/${c.id}`); goBack(); } catch (e) { Alert.alert('Could not delete', e.message); }
  });
  const deletePayment = (p) => confirm('Delete payment?', `${p.type} payment of ${pkr(p.amount)}`, async () => {
    try { await api.del(`/api/payments/${p.id}`); reload(); } catch (e) { Alert.alert('Could not delete', e.message); }
  });

  return (
    <View style={{ flex: 1 }}>
      <Header title={c ? c.name : 'Client'} subtitle={c ? c.visa_type : ' '} onBack={goBack} />
      {loading && !c ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : c && (
        <ScrollView contentContainerStyle={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.navy]} />}>
          <Card style={{ borderLeftWidth: 5, borderLeftColor: colors.gold }}>
            <Row label="Total agreed fee" value={pkr(c.total_fee)} bold />
            <Row label="Received" value={pkr(c.received)} color={colors.green} />
            <Row label="Balance left" value={pkr(c.balance)} bold color={c.balance > 0 ? colors.orange : colors.green} />
            <Row label="Planned but not received" value={pkr(c.pending)} />
          </Card>

          <Card>
            <Row label="Phone" value={c.phone || '-'} />
            <Row label="Agent" value={c.agent_name || 'No agent'} />
            <Row label="Sale date" value={niceDate(c.sale_date)} />
            {c.notes ? <Text style={{ color: colors.text, marginTop: 6 }}>{c.notes}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              {c.phone ? <Button small kind="outline" title="Call" onPress={() => Linking.openURL(`tel:${c.phone}`)} /> : null}
              <Button small kind="outline" title="Edit" onPress={() => setEditing(true)} />
              <Button small kind="danger" title="Delete" onPress={deleteClient} />
            </View>
          </Card>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={s.section}>Payments</Text>
            <Button small kind="gold" title="+ Add payment" onPress={() => setPayment({})} />
          </View>
          {c.payments.length === 0 ? <Card><Empty text="No payments yet. Add the initial payment." /></Card> :
            c.payments.map((p) => {
              const late = p.status === 'Pending' && p.due_date < todayISO();
              return (
                <Card key={p.id} onPress={() => setPayment(p)}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={s.title}>{p.type}</Text>
                    <Text style={s.title}>{pkr(p.amount)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
                    <Text style={{ color: colors.muted, fontSize: 13 }}>
                      {p.status === 'Received' ? `Received ${niceDate(p.received_date)}` : `Due ${niceDate(p.due_date)}`}
                    </Text>
                    <Badge tone={p.status === 'Received' ? 'green' : late ? 'red' : 'orange'}
                      text={p.status === 'Received' ? 'Received' : late ? 'Overdue' : 'Pending'} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                    {p.status === 'Pending' ? (
                      <Button small kind="primary" title="Mark received today" loading={busy === p.id} onPress={() => markReceived(p)} />
                    ) : null}
                    <Button small kind="danger" title="Delete" onPress={() => deletePayment(p)} />
                  </View>
                </Card>
              );
            })}
          <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Tap a payment to edit it.</Text>
        </ScrollView>
      )}
      <ClientForm visible={editing} client={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />
      <PaymentForm clientId={params.id} payment={payment} onClose={() => setPayment(null)}
        onSaved={() => { setPayment(null); reload(); }} />
    </View>
  );
}

function PaymentForm({ clientId, payment, onClose, onSaved }) {
  const visible = payment !== null;
  const isEdit = visible && payment.id;
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setError('');
    setForm(isEdit
      ? { type: payment.type, amount: String(payment.amount), due_date: payment.due_date, status: payment.status, received_date: payment.received_date || todayISO() }
      : { type: 'Initial', amount: '', due_date: todayISO(), status: 'Pending', received_date: todayISO() });
  }, [payment]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!form.amount || isNaN(Number(form.amount)) || Number(form.amount) <= 0) return setError('Please enter the amount as a number.');
    if (!isValidDate(form.due_date)) return setError('Due date must look like 2026-12-04.');
    if (form.status === 'Received' && !isValidDate(form.received_date)) return setError('Received date must look like 2026-12-04.');
    setSaving(true);
    setError('');
    try {
      const body = { ...form, amount: Number(form.amount) };
      if (isEdit) await api.put(`/api/payments/${payment.id}`, body);
      else await api.post(`/api/clients/${clientId}/payments`, body);
      onSaved();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal visible={visible} title={isEdit ? 'Edit payment' : 'New payment'} onClose={onClose} onSave={save} saving={saving} error={error}>
      <Choice label="Payment type" options={TYPES} value={form.type} onChange={set('type')} />
      <Field label="Amount (Rs)" value={form.amount} onChangeText={set('amount')} keyboardType="numeric" placeholder="150000" />
      <Field label="Due date (YYYY-MM-DD)" value={form.due_date} onChangeText={set('due_date')} />
      <Choice label="Status" options={['Pending', 'Received']} value={form.status} onChange={set('status')} />
      {form.status === 'Received' ? (
        <Field label="Received date (YYYY-MM-DD)" value={form.received_date} onChangeText={set('received_date')} />
      ) : null}
    </FormModal>
  );
}
