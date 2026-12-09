import { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert,
  RefreshControl, Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { scanGuestList, registerGuestEntry } from '../../services/api';
import { COLORS } from '../../config/constants';

/**
 * Lista de invitados escaneada por el guardia: ve a todos, con el estado
 * que eligió el propietario, busca por nombre o DNI a la persona que tiene
 * enfrente y registra su ingreso. Cada persona entra una sola vez.
 */
export default function GuestListCheckScreen({ route }) {
  const [list, setList] = useState(route.params.list);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  async function refresh() {
    try {
      const { data } = await scanGuestList(list.id);
      setList(data);
    } catch (err) {
      Alert.alert('Lista no disponible', err.response?.data?.error || err.message);
    } finally { setRefreshing(false); }
  }

  function confirmEntry(m) {
    const docLine = m.documentNumber
      ? `\n\nVerificá el documento: DNI ${m.documentNumber}`
      : '\n\nEsta persona no tiene DNI cargado — confirmá su identidad antes de dejarla pasar.';
    Alert.alert('Registrar ingreso', `${m.fullName}${docLine}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Registrar ingreso', onPress: () => enter(m) },
    ]);
  }

  async function enter(m) {
    setBusyId(m.id);
    try {
      const { data } = await registerGuestEntry(list.id, m.id);
      if (data.list) setList(data.list);
    } catch (err) {
      Alert.alert('No se pudo registrar', err.response?.data?.error || err.message);
      refresh();
    } finally { setBusyId(null); }
  }

  function showNotAdmitted(m) {
    Alert.alert(
      'NO admitido',
      `El propietario marcó a ${m.fullName} como NO admitido.${list.owner.contact ? '\n\nSi hay dudas, llamá al propietario.' : ''}`
    );
  }

  const q = query.trim().toLowerCase();
  const members = q
    ? list.members.filter((m) => m.fullName.toLowerCase().includes(q) || (m.documentNumber || '').includes(q))
    : list.members;
  const entered = list.members.filter((m) => m.enteredAt).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{list.name}</Text>
        <Text style={styles.meta}>
          Lista de {list.owner.name} · {entered}/{list.members.length} ingresaron
        </Text>
        <Text style={styles.meta}>
          Vence: {new Date(list.expiresAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        </Text>
        {!!list.owner.contact && (
          <TouchableOpacity style={styles.callBtn} onPress={() => Linking.openURL(`tel:${list.owner.contact}`)}>
            <Ionicons name="call-outline" size={15} color={COLORS.accent} />
            <Text style={styles.callText}>Llamar al propietario ({list.owner.contact})</Text>
          </TouchableOpacity>
        )}
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color="rgba(255,255,255,0.4)" />
          <TextInput
            style={styles.search}
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar por nombre o DNI"
            placeholderTextColor="rgba(255,255,255,0.3)"
          />
        </View>
      </View>

      <FlatList
        data={members}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); refresh(); }} tintColor={COLORS.accent} />}
        ListEmptyComponent={<Text style={styles.empty}>Nadie coincide con la búsqueda</Text>}
        renderItem={({ item: m }) => {
          const state = m.enteredAt ? 'entered' : m.admitted ? 'admitted' : 'denied';
          return (
            <View style={[styles.row, state === 'denied' && styles.rowDenied]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, state === 'entered' && styles.nameEntered]}>{m.fullName}</Text>
                <Text style={styles.doc}>{m.documentNumber ? `DNI ${m.documentNumber}` : 'Sin DNI'}</Text>
              </View>
              {state === 'entered' && (
                <Text style={styles.enteredText}>
                  Ingresó {new Date(m.enteredAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                </Text>
              )}
              {state === 'denied' && (
                <TouchableOpacity style={styles.deniedBadge} onPress={() => showNotAdmitted(m)}>
                  <Text style={styles.deniedText}>NO ADMITIDO</Text>
                </TouchableOpacity>
              )}
              {state === 'admitted' && (
                <TouchableOpacity style={styles.enterBtn} onPress={() => confirmEntry(m)} disabled={busyId === m.id}>
                  <Ionicons name="log-in-outline" size={15} color={COLORS.white} />
                  <Text style={styles.enterText}>{busyId === m.id ? '...' : 'Ingresar'}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.primaryDark },
  header: { padding: 16, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceBorder, backgroundColor: COLORS.primary },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  meta: { fontSize: 12, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  callText: { color: COLORS.accent, fontWeight: '600', fontSize: 13 },
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12,
    backgroundColor: COLORS.surface, borderRadius: 10, paddingHorizontal: 12,
    borderWidth: 1, borderColor: COLORS.surfaceBorder,
  },
  search: { flex: 1, color: COLORS.white, fontSize: 14, paddingVertical: 10 },
  list: { padding: 16, gap: 8, paddingBottom: 40 },
  empty: { textAlign: 'center', color: 'rgba(255,255,255,0.35)', marginTop: 30 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 14,
    borderWidth: 1, borderColor: COLORS.surfaceBorder,
  },
  rowDenied: { borderColor: COLORS.danger + '66', borderLeftWidth: 3, borderLeftColor: COLORS.danger },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.white },
  nameEntered: { color: 'rgba(255,255,255,0.45)' },
  doc: { fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 2 },
  enteredText: { fontSize: 12, fontWeight: '700', color: COLORS.info },
  deniedBadge: { backgroundColor: 'rgba(239,68,68,0.15)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  deniedText: { color: COLORS.danger, fontWeight: '800', fontSize: 11 },
  enterBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.success, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  enterText: { color: COLORS.white, fontWeight: '700', fontSize: 13 },
});
