import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { getGuardWorkload } from '../../services/api';
import { COLORS } from '../../config/constants';

// Mismos valores que acepta utils/periodRange.js en el backend.
const PERIODS = [
  { value: 'week',  label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'year',  label: 'Año' },
  { value: null,    label: 'Total' },
];

/**
 * Carga de trabajo por guardia: una tarjeta por guardia con horas
 * trabajadas, rondas, visitas, tareas y alertas en el período — para
 * comparar entre ellos (Estadísticas da el total, no la comparación).
 */
export default function GuardWorkloadScreen() {
  const [period, setPeriod] = useState('month');
  const [rows, setRows] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { load(); }, [period]);

  async function load() {
    try {
      const { data } = await getGuardWorkload(period ? { period } : {});
      // Más horas trabajadas primero: es lo primero que se mira al comparar.
      setRows([...data.rows].sort((a, b) => b.hoursWorked - a.hoursWorked));
    } catch {} finally { setRefreshing(false); }
  }

  return (
    <View style={styles.container}>
      <View style={styles.periodBar}>
        {PERIODS.map((p) => (
          <TouchableOpacity
            key={p.label}
            style={[styles.periodBtn, period === p.value && styles.periodBtnActive]}
            onPress={() => setPeriod(p.value)}
          >
            <Text style={[styles.periodText, period === p.value && styles.periodTextActive]}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.staffId}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.accent} />}
        ListEmptyComponent={<Text style={styles.empty}>No hay guardias activos</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.name}>{item.firstName} {item.lastName}</Text>
              <Text style={styles.hours}>{item.hoursWorked} h</Text>
            </View>
            <View style={styles.metrics}>
              <Metric label="Turnos" value={item.checkIns} />
              <Metric label="Tarde" value={item.lateCheckIns} warn={item.lateCheckIns > 0} />
              <Metric label="Rondas" value={item.roundsCompleted} />
              <Metric label="Visitas" value={item.visitsRegistered} />
              <Metric label="Tareas" value={item.assignmentsCompleted} />
              <Metric label="Alertas" value={item.alertsSent} />
            </View>
          </View>
        )}
      />
    </View>
  );
}

function Metric({ label, value, warn }) {
  return (
    <View style={styles.metric}>
      <Text style={[styles.metricValue, warn && { color: COLORS.warning }]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryDark },
  periodBar: { flexDirection: 'row', gap: 8, padding: 16, paddingBottom: 4 },
  periodBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.surface, alignItems: 'center', borderWidth: 1, borderColor: COLORS.surfaceBorder },
  periodBtnActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  periodText: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.5)' },
  periodTextActive: { color: COLORS.primary },
  list: { padding: 16, gap: 10 },
  empty: { textAlign: 'center', color: 'rgba(255,255,255,0.3)', marginTop: 60 },
  card: { backgroundColor: COLORS.surface, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.surfaceBorder },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.white },
  hours: { fontSize: 15, fontWeight: '800', color: COLORS.accent },
  metrics: { flexDirection: 'row', flexWrap: 'wrap' },
  metric: { width: '33.33%', paddingVertical: 6 },
  metricValue: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  metricLabel: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
});
