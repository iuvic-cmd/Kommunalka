import React, { useState, useEffect } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator,
} from 'react-native';
import { loadPayments, savePayments, typeInfo } from '../storage';
import { colors } from '../theme';

export default function PaymentsScreen({ navigation, refreshKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    setLoading(true);
    const data = await loadPayments();
    setItems(data.sort((a, b) => (a.date < b.date ? 1 : -1)));
    setLoading(false);
  };

  useEffect(() => { reload(); }, [refreshKey]);

  useEffect(() => {
    const unsub = navigation.addListener('focus', reload);
    return unsub;
  }, [navigation]);

  const pay = async (id) => {
    const updated = items.map(p =>
      p.id === id ? { ...p, isPaid: true, date: new Date().toISOString() } : p
    );
    setItems(updated);
    await savePayments(updated);
  };

  const remove = (id) => {
    Alert.alert('Удалить счёт?', 'Это действие нельзя отменить', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить', style: 'destructive',
        onPress: async () => {
          const updated = items.filter(p => p.id !== id);
          setItems(updated);
          await savePayments(updated);
        },
      },
    ]);
  };

  const renderItem = ({ item }) => {
    const t = typeInfo(item.type);
    return (
      <TouchableOpacity
        style={styles.card}
        onLongPress={() => remove(item.id)}
        activeOpacity={0.7}
      >
        <View style={styles.iconBox}>
          <Text style={{ fontSize: 22 }}>{t.icon}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t.label}</Text>
          <Text style={styles.sub}>Период: {item.period}</Text>
          {item.account ? (
            <Text style={styles.sub}>Л/с: {item.account}</Text>
          ) : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.amount}>{Number(item.amount).toFixed(2)} MDL</Text>
          {item.isPaid ? (
            <Text style={[styles.badge, { color: colors.green }]}>✓ Оплачено</Text>
          ) : (
            <TouchableOpacity style={styles.payBtn} onPress={() => pay(item.id)}>
              <Text style={styles.payBtnText}>Оплатить</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const unpaid = items.filter(i => !i.isPaid);
  const paid = items.filter(i => i.isPaid);
  const data = [
    ...(unpaid.length ? [{ header: 'К оплате' }, ...unpaid] : []),
    ...(paid.length ? [{ header: 'Оплачено' }, ...paid] : []),
  ];

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={data}
        keyExtractor={(item, idx) => item.id || `${item.header}-${idx}`}
        renderItem={({ item }) =>
          item.header
            ? <Text style={styles.sectionHeader}>{item.header}</Text>
            : renderItem({ item })
        }
        contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={{ fontSize: 40 }}>📄</Text>
            <Text style={styles.emptyText}>Счетов пока нет</Text>
            <Text style={styles.sub}>Нажмите + чтобы добавить</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: 14,
    padding: 14, marginBottom: 10,
    shadowColor: '#000', shadowOpacity: 0.04,
    shadowRadius: 6, shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  iconBox: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#EEF4FF',
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  sub: { fontSize: 12, color: colors.sub, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', color: colors.text },
  badge: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  payBtn: {
    marginTop: 6, backgroundColor: colors.primary,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8,
  },
  payBtnText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  sectionHeader: {
    fontSize: 13, fontWeight: '600', color: colors.sub,
    marginTop: 12, marginBottom: 8, textTransform: 'uppercase',
  },
  emptyText: { fontSize: 18, fontWeight: '600', color: colors.text, marginTop: 8 },
});
