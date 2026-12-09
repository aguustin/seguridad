import { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getMyGuestLists } from '../../services/api';
import { COLORS } from '../../config/constants';

export const LIST_STATUS = {
  active:    { label: 'Vigente',   color: COLORS.success },
  upcoming:  { label: 'Próxima',   color: COLORS.info },
  expired:   { label: 'Vencida',   color: 'rgba(255,255,255,0.35)' },
  cancelled: { label: 'Cancelada', color: COLORS.danger },
};

export function formatDateTime(d) {
  return new Date(d).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/**
 * Listas de invitados del propietario: un grupo de personas con un solo QR
 * (ej. un cumpleaños). Distinto de "Invitar visita", que es una persona y
 * un solo uso.
 */
export default function GuestListsScreen({ navigation }) {
  const [lists, setLists] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await getMyGuestLists();
      setLists(data);
    } catch {} finally { setRefreshing(false); }
  }, []);

  // Recarga al volver de crear/editar una lista.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={styles.container}>
      <FlatList
        data={lists}
        keyExtractor={(l) => l.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.accent} />}
        ListHeaderComponent={
          <Text style={styles.intro}>
            Armá una lista con las personas que esperás y compartí un solo QR. El guardia lo escanea, ve a quién admitiste y registra a cada uno cuando llega.
          </Text>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="people-outline" size={36} color="rgba(255,255,255,0.3)" />
            <Text style={styles.emptyText}>Todavía no creaste ninguna lista</Text>
          </View>
        }
        renderItem={({ item }) => {
          const s = LIST_STATUS[item.status];
          const entered = item.members.filter((m) => m.enteredAt).length;
          return (
            <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('GuestListDetail', { id: item.id })} activeOpacity={0.8}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.meta}>
                  {item.members.length} persona{item.members.length !== 1 ? 's' : ''} · {entered} ingresaron
                </Text>
                <Text style={styles.meta}>Vence: {formatDateTime(item.expiresAt)}</Text>
              </View>
              <Text style={[styles.status, { color: s.color }]}>{s.label}</Text>
              <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.3)" />
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('GuestListCreate')} activeOpacity={0.85}>
        <Ionicons name="add" size={28} color={COLORS.primary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryDark },
  list: { padding: 16, paddingBottom: 100, gap: 10 },
  intro: { fontSize: 13, color: 'rgba(255,255,255,0.45)', lineHeight: 19, marginBottom: 6 },
  empty: { alignItems: 'center', gap: 8, marginTop: 40 },
  emptyText: { fontSize: 13, color: 'rgba(255,255,255,0.45)' },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 14, padding: 16,
    borderWidth: 1, borderColor: COLORS.surfaceBorder,
  },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.white },
  meta: { fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  status: { fontSize: 12, fontWeight: '700' },
  fab: {
    position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28,
    backgroundColor: COLORS.accent, justifyContent: 'center', alignItems: 'center', elevation: 8,
  },
});
