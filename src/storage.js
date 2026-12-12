import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'payments_v1';

export const UTILITY_TYPES = [
  { id: 'water',       label: 'Вода',          icon: '💧' },
  { id: 'gas',         label: 'Газ',           icon: '🔥' },
  { id: 'electricity', label: 'Электричество', icon: '⚡' },
  { id: 'heating',     label: 'Отопление',     icon: '🌡️' },
  { id: 'trash',       label: 'Вывоз мусора',  icon: '🗑️' },
  { id: 'internet',    label: 'Интернет',      icon: '📶' },
  { id: 'other',       label: 'Прочее',        icon: '📄' },
];

export async function loadPayments() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export async function savePayments(list) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export function typeInfo(typeId) {
  return UTILITY_TYPES.find(t => t.id === typeId) || UTILITY_TYPES[6];
}

export function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
