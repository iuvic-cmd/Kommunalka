import React, { useMemo } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { colors } from '../theme';

export default function StatsScreen({ payments }) {
  const paid = payments.filter(p => p.isPaid).reduce((s, p) => s + Number(p.amount), 0);
  const debt = payments.filter(p => !p.isPaid).reduce((s, p) => s + Number(p.amount), 0);

  const monthly = useMemo(() => {
    const map = {};
    payments.forEach(p => {
      map[p.period] = (map[p.period] || 0) + Number(p.amount);
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6);
  }, [payments]);

  const maxVal = Math.max(...monthly.map(([, v]) => v), 1);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <View style={[styles.summaryCard, { backgroundColor: '#E8F9EE' }]}>
          <Text style={styles.summaryLabel}>Оплачено</Text>
          <Text style={[styles.summaryValue, { color: colors.green }]}>
            {paid.toFixed(2)}
          </Text>
          <Text style={styles.summaryUnit}>MDL</Text>
        </View>
        <View style={[styles.summaryCard, { backgroundColor: '#FFECEB' }]}>
          <Text style={styles.summaryLabel}>Долг</Text>
          <Text style={[styles.summaryValue, { color: colors.red }]}>
            {debt.toFixed(2)}
          </Text>
          <Text style={styles.summaryUnit}>MDL</Text>
        </View>
      </View>

      <Text style={styles.chartTitle}>Расходы по месяцам</Text>
      {monthly.length === 0 ? (
        <Text style={{ color: colors.sub, textAlign: 'center', marginTop: 40 }}>
          Нет данных для графика
        </Text>
      ) : (
        <View style={styles.chart}>
          {monthly.map(([month, total]) => {
            const h = (total / maxVal) * 140;
            return (
              <View key={month} style={styles.barCol}>
                <Text style={styles.barValue}>{total.toFixed(0)}</Text>
                <View style={[styles.bar, { height: h }]} />
                <Text style={styles.barLabel}>{month.slice(5)}</Text>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  summaryCard: {
    flex: 1, borderRadius: 16, padding: 16,
  },
  summaryLabel: { fontSize: 12, color: colors.sub, fontWeight: '600' },
  summaryValue: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  summaryUnit: { fontSize: 11, color: colors.sub, marginTop: 2 },
  chartTitle: {
    fontSize: 15, fontWeight: '700', color: colors.text,
    marginTop: 24, marginBottom: 16,
  },
  chart: {
    flexDirection: 'row', alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: colors.card, borderRadius: 16,
    padding: 16, height: 220,
  },
  barCol: { alignItems: 'center', flex: 1 },
  bar: {
    width: 24, backgroundColor: colors.primary,
    borderRadius: 6, marginVertical: 6,
  },
  barValue: { fontSize: 10, color: colors.sub },
  barLabel: { fontSize: 10, color: colors.sub, marginTop: 2 },
});
