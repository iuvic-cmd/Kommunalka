import React, { useState, useMemo } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, Switch,
} from 'react-native';
import { UTILITY_TYPES, typeInfo } from '../storage';
import { colors } from '../theme';

export default function HistoryScreen({ payments }) {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState(null);
  const [onlyPaid, setOnlyPaid] = useState(false);

  const filtered = useMemo(() => {
    return payments.filter(p => {
      if (filterType && p.type !== filterType) return false;
      if (onlyPaid && !p.isPaid) return false;
      if (query) {
        const t = typeInfo(p.type);
        const q = query.toLowerCase();
        if (
          !t.label.toLowerCase().includes(q) &&
          !p.period.includes(q) &&
          !String(p.amount).includes(q)
        ) return false;
      }
      return true;
    });
  }, [payments, query, filterType, onlyPaid]);

  const total = filtered.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <View style={styles.container}>
      <View style={{ padding: 16, paddingBottom: 8 }}>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="🔍 Поиск по типу, периоду, сумме"
          placeholderTextColor={colors.sub}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <TouchableOpacity
            style={[styles.chip, !filterType && styles.chipActive]}
            onPress={() => setFilterType(null)}
          >
            <Text style={[styles.chipText, !filterType && { color: colors.primary }]}>
              Все
            </Text>
          </TouchableOpacity>
          {UTILITY_TYPES.map(t => (
            <TouchableOpacity
              key={t.id}
              style={[styles.chip, filterType === t.id && styles.chipActive]}
              onPress={() => setFilterType(t.id)}
            >
              <Text style={[styles.chipText, filterType === t.id && { color: colors.primary }]}>
                {t.icon} {t.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <Text style={styles.totalText}>Найдено: {filtered.length} · {total.toFixed(2)} MDL</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 12, color: colors.sub }}>Только оплачено</Text>
            <Switch value={onlyPaid} onValueChange={setOnlyPaid} />
          </View>
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        renderItem={({ item }) => {
          const t = typeInfo(item.type);
          return (
            <View style={styles.card}>
              <Text style={{ fontSize: 22, marginRight: 12 }}>{t.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{t.label}</Text>
                <Text style={styles.cardSub}>Период: {item.period}</Text>
                <Text style={styles.cardSub}>
                  {new Date(item.date).toLocaleDateString('ru-RU')}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.cardAmount}>{Number(item.amount).toFixed(2)} MDL</Text>
                <Text style={{ fontSize: 14, color: item.isPaid ? colors.green : colors.orange }}>
                  {item.isPaid ? '✓' : '⏱'}
                </Text>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', padding: 40 }}>
            <Text style={{ fontSize: 40 }}>🔍</Text>
            <Text style={{ color: colors.sub, marginTop: 8 }}>Ничего не найдено</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  search: {
    backgroundColor: colors.card, borderRadius: 12,
    padding: 12, fontSize: 15, color: colors.text,
  },
  chip: {
    backgroundColor: colors.card, borderRadius: 20,
    paddingHorizontal: 12, paddingVertical: 8,
    borderWidth: 1.5, borderColor: 'transparent',
  },
  chipActive: { borderColor: colors.primary, backgroundColor: '#EEF4FF' },
  chipText: { fontSize: 12, color: colors.text },
  totalText: { fontSize: 12, fontWeight: '600', color: colors.sub },
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: 12,
    padding: 14, marginBottom: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  cardSub: { fontSize: 11, color: colors.sub, marginTop: 2 },
  cardAmount: { fontSize: 14, fontWeight: '700', color: colors.text },
});
