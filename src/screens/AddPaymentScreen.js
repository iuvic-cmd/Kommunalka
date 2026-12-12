import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, Switch, Platform,
} from 'react-native';
import { loadPayments, savePayments, UTILITY_TYPES, currentPeriod } from '../storage';
import { colors } from '../theme';

export default function AddPaymentScreen({ navigation }) {
  const [type, setType] = useState('water');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('');
  const [note, setNote] = useState('');
  const [period, setPeriod] = useState(currentPeriod());
  const [isPaid, setIsPaid] = useState(false);

  const save = async () => {
    if (!amount || isNaN(Number(amount))) {
      Alert.alert('Ошибка', 'Введите корректную сумму');
      return;
    }
    const list = await loadPayments();
    const newPayment = {
      id: Date.now().toString(),
      type,
      amount: Number(amount),
      account,
      note,
      period,
      isPaid,
      date: new Date().toISOString(),
    };
    list.push(newPayment);
    await savePayments(list);
    navigation.goBack();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <Text style={styles.label}>Тип услуги</Text>
      <View style={styles.typeGrid}>
        {UTILITY_TYPES.map(t => (
          <TouchableOpacity
            key={t.id}
            style={[styles.typeChip, type === t.id && styles.typeChipActive]}
            onPress={() => setType(t.id)}
          >
            <Text style={{ fontSize: 20 }}>{t.icon}</Text>
            <Text style={[
              styles.typeChipText,
              type === t.id && { color: colors.primary, fontWeight: '700' },
            ]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Сумма (MDL)</Text>
      <TextInput
        style={styles.input}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={colors.sub}
      />

      <Text style={styles.label}>Период (ГГГГ-ММ)</Text>
      <TextInput
        style={styles.input}
        value={period}
        onChangeText={setPeriod}
        placeholder="2026-12"
        placeholderTextColor={colors.sub}
      />

      <Text style={styles.label}>Лицевой счёт (необязательно)</Text>
      <TextInput
        style={styles.input}
        value={account}
        onChangeText={setAccount}
        placeholder="Номер"
        placeholderTextColor={colors.sub}
      />

      <Text style={styles.label}>Примечание</Text>
      <TextInput
        style={[styles.input, { height: 80 }]}
        value={note}
        onChangeText={setNote}
        multiline
        placeholder="Необязательно"
        placeholderTextColor={colors.sub}
      />

      <View style={styles.switchRow}>
        <Text style={styles.label}>Уже оплачено</Text>
        <Switch value={isPaid} onValueChange={setIsPaid} />
      </View>

      <TouchableOpacity style={styles.saveBtn} onPress={save}>
        <Text style={styles.saveBtnText}>Сохранить счёт</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  label: {
    fontSize: 13, fontWeight: '600', color: colors.sub,
    marginTop: 16, marginBottom: 8, textTransform: 'uppercase',
  },
  input: {
    backgroundColor: colors.card, borderRadius: 12,
    padding: 14, fontSize: 16, color: colors.text,
  },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.card, borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 10,
    borderWidth: 1.5, borderColor: 'transparent',
  },
  typeChipActive: { borderColor: colors.primary, backgroundColor: '#EEF4FF' },
  typeChipText: { fontSize: 13, color: colors.text },
  switchRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 8,
  },
  saveBtn: {
    backgroundColor: colors.primary, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginTop: 24, marginBottom: 40,
  },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
