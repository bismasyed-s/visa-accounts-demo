import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { Choice, Field, FormModal } from '../components';
import { isValidDate, todayISO } from '../format';

export const VISA_TYPES = ['Schengen Visit', 'UK Visit', 'UK Student', 'Canada Visit', 'Dubai Work', 'Other'];

// Add or edit a client. `client` is null when adding.
export default function ClientForm({ visible, client, onClose, onSaved }) {
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError('');
    setForm(client ? {
      name: client.name, phone: client.phone || '', agent_id: client.agent_id,
      visa: VISA_TYPES.includes(client.visa_type) ? client.visa_type : 'Other',
      other: VISA_TYPES.includes(client.visa_type) ? '' : client.visa_type,
      total_fee: String(client.total_fee), sale_date: client.sale_date, notes: client.notes || '',
    } : { name: '', phone: '', agent_id: null, visa: 'Schengen Visit', other: '', total_fee: '', sale_date: todayISO(), notes: '' });
    api.get('/api/agents').then(setAgents).catch(() => setAgents([]));
  }, [visible, client]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    const visa_type = form.visa === 'Other' ? form.other.trim() : form.visa;
    if (!form.name.trim()) return setError('Please enter the client name.');
    if (!visa_type) return setError('Please enter the visa type.');
    if (form.total_fee === '' || isNaN(Number(form.total_fee)) || Number(form.total_fee) < 0) return setError('Please enter the total fee as a number.');
    if (!isValidDate(form.sale_date)) return setError('Sale date must look like 2026-12-04.');
    setSaving(true);
    setError('');
    try {
      const body = { name: form.name, phone: form.phone, visa_type, agent_id: form.agent_id,
        total_fee: Number(form.total_fee), sale_date: form.sale_date, notes: form.notes };
      const saved = client ? await api.put(`/api/clients/${client.id}`, body) : await api.post('/api/clients', body);
      onSaved(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormModal visible={visible} title={client ? 'Edit client' : 'New client'} onClose={onClose} onSave={save} saving={saving} error={error}>
      <Field label="Client name" value={form.name} onChangeText={set('name')} placeholder="e.g. Ali Raza" />
      <Field label="Phone" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" placeholder="0300-1234567" />
      <Choice label="Visa type" options={VISA_TYPES} value={form.visa} onChange={set('visa')} />
      {form.visa === 'Other' ? <Field label="Other visa type" value={form.other} onChangeText={set('other')} placeholder="e.g. Turkey Visit" /> : null}
      <Choice label="Agent who made the sale"
        options={[{ value: null, label: 'No agent' }, ...agents.map((a) => ({ value: a.id, label: a.name }))]}
        value={form.agent_id ?? null} onChange={set('agent_id')} />
      <Field label="Total agreed fee (Rs)" value={form.total_fee} onChangeText={set('total_fee')} keyboardType="numeric" placeholder="350000" />
      <Field label="Sale date (YYYY-MM-DD)" value={form.sale_date} onChangeText={set('sale_date')} placeholder="2026-12-04" />
      <Field label="Notes (optional)" value={form.notes} onChangeText={set('notes')} placeholder="Anything to remember" multiline />
    </FormModal>
  );
}
