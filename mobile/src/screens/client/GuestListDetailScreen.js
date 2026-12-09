import { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert, Image,
  RefreshControl, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  getMyGuestList, addGuestListMember, updateGuestListMember,
  removeGuestListMember, cancelGuestList,
} from '../../services/api';
import { shareQrImage } from '../../utils/shareQr';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { COLORS } from '../../config/constants';
import { LIST_STATUS, formatDateTime } from './GuestListsScreen';

export default function GuestListDetailScreen({ route }) {
  const { id } = route.params;
  const [list, setList] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDoc, setNewDoc] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await getMyGuestList(id);
      setList(data);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || err.message);
    } finally { setRefreshing(false); }
  }, [id]);

  // Recarga al volver a la pantalla: puede haber entrado alguien mientras tanto.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Todas las acciones devuelven la lista completa actualizada.
  async function run(action) {
    try {
      const { data } = await action();
      setList(data);
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || err.message);
    }
  }

  async function handleAdd() {
    if (!newName.trim()) return Alert.alert('Falta el nombre', 'Escribí el nombre de la persona');
    setAdding(true);
    await run(() => addGuestListMember(id, { fullName: newName.trim(), documentNumber: newDoc.trim(), admitted: true }));
    setNewName('');
    setNewDoc('');
    setAdding(false);
  }

  function handleRemove(m) {
    Alert.alert('Quitar de la lista', `¿Quitar a ${m.fullName}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => run(() => removeGuestListMember(id, m.id)) },
    ]);
  }

  function handleCancelList() {
    Alert.alert('Cancelar lista', 'El QR deja de funcionar al instante para todos los invitados. ¿Seguro?', [
      { text: 'No', style: 'cancel' },
      { text: 'Cancelar lista', style: 'destructive', onPress: () => run(() => cancelGuestList(id)) },
    ]);
  }

  async function handleShare() {
    try {
      const shared = await shareQrImage(list.qrDataUrl, list.name);
      if (!shared) {
        Alert.alert(
          'Compartir no disponible',
          'Esta versión de la app todavía no puede compartir imágenes. Hacé una captura de pantalla del QR y mandala por WhatsApp.'
        );
      }
    } catch (err) {
      Alert.alert('Error', 'No se pudo compartir el QR');
    }
  }

  if (!list) {
    return <View style={styles.loading}><ActivityIndicator color={COLORS.accent} size="large" /></View>;
  }

  const s = LIST_STATUS[list.status];
  const editable = list.status === 'active' || list.status === 'upcoming';
  const entered = list.members.filter((m) => m.enteredAt).length;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.primaryDark }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.accent} />}
      >
        <View style={styles.headerRow}>
          <Text style={styles.title}>{list.name}</Text>
          <Text style={[styles.status, { color: s.color }]}>{s.label}</Text>
        </View>
        <Text style={styles.meta}>Del {formatDateTime(list.startsAt)} al {formatDateTime(list.expiresAt)}</Text>

        {list.qrDataUrl && (
          <View style={styles.qrCard}>
            <Image source={{ uri: list.qrDataUrl }} style={styles.qrImage} />
            <Text style={styles.qrHint}>
              Un solo QR para toda la lista. Cada invitado lo muestra en la entrada y el guardia lo identifica por nombre{'\n'}(y DNI, si lo cargaste).
            </Text>
            <Button title="Compartir QR" onPress={handleShare} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </View>
        )}

        <Text style={styles.sectionTitle}>Personas · {entered}/{list.members.length} ingresaron</Text>
        {list.members.map((m) => (
          <View key={m.id} style={styles.memberRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName}>{m.fullName}</Text>
              <Text style={styles.memberDoc}>{m.documentNumber ? `DNI ${m.documentNumber}` : 'Sin DNI'}</Text>
            </View>
            {m.enteredAt ? (
              <Text style={styles.enteredText}>Ingresó {new Date(m.enteredAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</Text>
            ) : (
              <>
                <Text style={[styles.admittedLabel, { color: m.admitted ? COLORS.success : COLORS.danger }]}>
                  {m.admitted ? 'Admitido' : 'No admitido'}
                </Text>
                <Switch
                  value={m.admitted}
                  disabled={!editable}
                  onValueChange={(v) => run(() => updateGuestListMember(id, m.id, { admitted: v }))}
                  trackColor={{ true: COLORS.success, false: COLORS.danger }}
                />
                {editable && (
                  <TouchableOpacity onPress={() => handleRemove(m)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Ionicons name="trash-outline" size={18} color="rgba(255,255,255,0.4)" />
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        ))}

        {editable && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Agregar persona</Text>
            <Input dark label="Nombre y apellido" value={newName} onChangeText={setNewName} placeholder="Ej: Juan Pérez" icon="person-outline" />
            <Input dark label="DNI (recomendado)" value={newDoc} onChangeText={setNewDoc} placeholder="Para que el guardia pueda verificarlo" icon="card-outline" keyboardType="numeric" />
            <Button title="Agregar" onPress={handleAdd} loading={adding} />

            <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelList}>
              <Ionicons name="close-circle-outline" size={16} color={COLORS.danger} />
              <Text style={styles.cancelBtnText}>Cancelar lista</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.primaryDark },
  content: { padding: 20, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 20, fontWeight: '800', color: COLORS.white, flex: 1 },
  status: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 4, marginBottom: 16 },
  qrCard: {
    backgroundColor: COLORS.surface, borderRadius: 16, padding: 20, alignItems: 'center',
    marginBottom: 20, borderWidth: 1.5, borderColor: COLORS.accent,
  },
  qrImage: { width: 220, height: 220, borderRadius: 8, backgroundColor: COLORS.white },
  qrHint: { fontSize: 12, color: 'rgba(255,255,255,0.5)', textAlign: 'center', marginTop: 10, lineHeight: 17 },
  sectionTitle: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.35)', letterSpacing: 1, textTransform: 'uppercase', marginBottom: 10 },
  memberRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: COLORS.surfaceBorder,
  },
  memberName: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  memberDoc: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  admittedLabel: { fontSize: 11, fontWeight: '700' },
  enteredText: { fontSize: 12, fontWeight: '700', color: COLORS.info },
  cancelBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 24, padding: 10 },
  cancelBtnText: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },
});
