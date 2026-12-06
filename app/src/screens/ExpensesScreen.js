import React, { useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { api } from '../api';
import { Card, Choice, Empty, ErrorView, Field, FormModal, Header, Loading, MonthPicker, s, useLoad } from '../components';
import { isValidDate, niceDate, niceMonth, pkr, thisMonth, todayISO } from '../format';
import { colors } from '../theme';

const CATEGORIES = ['Rent', 'Salaries', 'Utilities', 'Marketing', 'Visa fees', 'Travel', 'Other'];

export default function ExpensesScreen() {
  const [month, setMonth] = useState(thisMonth());
  const { data, loading, refreshing, error, reload, refresh } = useLoad(() => api.get(`/api/expenses?month=${month}`), [month]);
  const [expense, setExpense] = useState(null);
  const total = (data || []).reduce((sum, e) => sum + e.amount, 0);

  function remove(e) {
    Alert.alert('Delete expense?', `${e.title} - ${pkr(e.amount)}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.del(`/api/expenses/${e.id}`); reload(); } catch (err) { Alert.alert('Could not delete', err.message); }
      } },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <Header title="Expenses" subtitle={data ? `${niceMonth(month)}: ${pkr(total)}` : ' '} />
      <View style={{ padding: 14, paddingBottom: 0 }}>
        <MonthPicker value={month} onChange={setMonth} />
      </View>
      {loading ? <Loading /> : error ? <ErrorView message={error} onRetry={reload} /> : (
        <FlatList
          data={data}
          keyExtractor={(e) => String(e.id)}
          contentContainerStyle={[s.list, { paddingTop: 0 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.navy]} />}
          ListEmptyComponent={<Empty text="No expenses in this month." />}
          ListFooterComponent={data && data.length ? <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center' }}>Tap to edit, press and hold to delete.</Text> : null}
          renderItem={({ item: e }) => (
            <Card onPress={() => setExpense(e)} onLongPress={() => remove(e)}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={s.title}>{e.title}</Text>
                <Text style={[s.title, { color: colors.red }]}>{pkr(e.amount)}</Text>
              </View>
              <Text style={{ color: colors.muted, marginTop: 4 }}>{e.category} · {niceDate(e.expense_date)}</Text>
            </Card>
          )}
        />
      )}
      <Pressable style={s.fab} onPress={() => setExpense({})}><Text style={s.fabText}>+ Add expense</Text></Pressable>
      <ExpenseForm expense={expense} month={month} onClose={() => setExpense(null)} onSaved={() => { setExpense(null); reload(); }} />
    </View>
  );
}

function ExpenseForm({ expense, month, onClose, onSaved }) {
  const visible = expense !== null;
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError('');
    const defaultDate = month === thisMonth() ? todayISO() : `${month}-01`;
    setForm(expense.id
      ? { title: expense.title, category: expense.category, amount: String(expense.amount), expense_date: expense.expense_date }
      : { title: '', category: 'Other', amount: '', expense_date: defaultDate });
  }, [expense]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!form.title.trim()) return setError('Please enter what the expense was for.');
    if (!form.amount || isNaN(Number(form.amount)) || Number(form.amount) <= 0) return setError('Please enter the amount as a number.');
    if (!isValidDate(form.expense_date)) return setError('Date must look like 2026-12-04.');
    setSaving(true);
    try {
      const body = { ...form, amount: Number(form.amount) };
      if (expense.id) await api.put(`/api/expenses/${expense.id}`, body);
      else await api.post('/api/expenses', body);
      onSaved();
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  return (
    <FormModal visible={visible} title={expense && expense.id ? 'Edit expense' : 'New expense'} onClose={onClose} onSave={save} saving={saving} error={error}>
      <Field label="What was it for?" value={form.title} onChangeText={set('title')} placeholder="e.g. Office rent" />
      <Choice label="Category" options={CATEGORIES} value={form.category} onChange={set('category')} />
      <Field label="Amount (Rs)" value={form.amount} onChangeText={set('amount')} keyboardType="numeric" placeholder="25000" />
      <Field label="Date (YYYY-MM-DD)" value={form.expense_date} onChangeText={set('expense_date')} />
    </FormModal>
  );
}
