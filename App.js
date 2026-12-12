import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { loadPayments } from './src/storage';
import { colors } from './src/theme';

import PaymentsScreen from './src/screens/PaymentsScreen';
import AddPaymentScreen from './src/screens/AddPaymentScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import StatsScreen from './src/screens/StatsScreen';

const Tab = createBottomTabNavigator();

export default function App() {
  const [payments, setPayments] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showAdd, setShowAdd] = useState(false);

  const reload = async () => {
    const data = await loadPayments();
    setPayments(data);
    setRefreshKey(k => k + 1);
  };

  useEffect(() => { reload(); }, []);

  if (showAdd) {
    return (
      <NavigationContainer>
        <StatusBar barStyle="dark-content" />
        <AddPaymentScreen
          navigation={{
            goBack: () => { setShowAdd(false); reload(); },
          }}
        />
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar barStyle="dark-content" />
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerTitleStyle: { fontWeight: '800', fontSize: 22 },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.sub,
          tabBarStyle: {
            borderTopColor: colors.border,
            backgroundColor: colors.card,
          },
          tabBarIcon: ({ color, size }) => {
            const icons = {
              'Счета': '📄',
              'История': '🕐',
              'Статистика': '📊',
            };
            return <Text style={{ fontSize: size }}>{icons[route.name]}</Text>;
          },
        })}
      >
        <Tab.Screen name="Счета">
          {() => (
            <View style={{ flex: 1 }}>
              <PaymentsScreen refreshKey={refreshKey} navigation={{ addListener: () => () => {} }} />
              <TouchableOpacity style={styles.fab} onPress={() => setShowAdd(true)}>
                <Text style={styles.fabText}>+</Text>
              </TouchableOpacity>
            </View>
          )}
        </Tab.Screen>
        <Tab.Screen name="История">
          {() => <HistoryScreen payments={payments} />}
        </Tab.Screen>
        <Tab.Screen name="Статистика">
          {() => <StatsScreen payments={payments} />}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20, bottom: 20,
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 }, elevation: 5,
  },
  fabText: { color: '#fff', fontSize: 32, fontWeight: '300', marginTop: -3 },
});
