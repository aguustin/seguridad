import { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, Alert,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createGuestList } from '../../services/api';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { COLORS } from '../../config/constants';

// Atajos en vez de un selector de fecha (la app no tiene uno): cubren el
// caso típico — un evento hoy, mañana o pasado — sin agregar dependencias.
const START_OPTIONS = [
  { label: 'Hoy',           daysAhead: 0 },
  { label: 'Mañana',        daysAhead: 1 },
  { label: 'Pasado mañana', daysAhead: 2 },
];
const DURATION_OPTIONS = [
  { label: '1 día',   days: 1 },
  { label: '3 días',  days: 3 },
  { label: '7 días',  days: 7 },
  { label: '30 días', days: 30 }, // máximo que acepta el backend
];

function computeRange(daysAhead, days) {
  let start;
  if (daysAhead === 0) {
    start = new Date();
  } else {
    start = new Date();
    start.setDate(start.getDate() + daysAhead);
    start.setHours(0, 0, 0, 0);
  }
  const end = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
  return { start, end };
}

export default function GuestListCreateScreen({ navigation }) {
  const [name, setName] = useState('');
  const [startIdx, setStartIdx] = useState(0);
  const [durationIdx, setDurationIdx] = useState(0);
  const [members, setMembers] = useState([]);
  const [newName, setNewName] = useState('');
  const [newDoc, setNewDoc] = useState('');
  const [saving, setSaving] = useState(false);

  const { start, end } = computeRange(START_OPTIONS[startIdx].daysAhead, DURATION_OPTIONS[durationIdx].days);

  function addMember() {
    if (!newName.trim()) return Alert.alert('Falta el nombre', 'Escribí el nombre de la persona');
    setMembers((p) => [...p, { key: `${Date.now()}-${p.length}`, fullName: newName.trim(), documentNumber: newDoc.trim(), admitted: true }]);
    setNewName('');
    setNewDoc('');
  }

  async function handleCreate() {
    if (!name.trim()) return Alert.alert('Falta el nombre', 'Poné un nombre a la lista (ej. "Cumpleaños de Sofía")');
    if (members.length === 0) return Alert.alert('Lista vacía', 'Agregá al menos una persona');
    setSaving(true);
    try {
      const { data } = await createGuestList({
        name: name.trim(),
        startsAt: start.toISOString(),
        expiresAt: end.toISOString(),
        members: members.map(({ fullName, documentNumber, admitted }) => ({ fullName, documentNumber, admitted })),
      });
      navigation.replace('GuestListDetail', { id: data.id });
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || err.message);
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.primaryDark }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Input dark label="Nombre de la lista *" value={name} onChangeText={setName} placeholder='Ej: Cumpleaños de Sofía' icon="pricetag-outline" />

        <Text style={styles.label}>Empieza</Text>
        <View style={styles.chips}>
          {START_OPTIONS.map((o, i) => (
            <Chip key={o.label} label={o.label} active={startIdx === i} onPress={() => setStartIdx(i)} />
          ))}
        </View>

        <Text style={styles.label}>Dura</Text>
        <View style={styles.chips}>
          {DURATION_OPTIONS.map((o, i) => (
            <Chip key={o.label} label={o.label} active={durationIdx === i} onPress={() => setDurationIdx(i)} />
          ))}
        </View>
        <Text style={styles.range}>
          Válida del {start.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} al {end.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        </Text>

        <Text style={styles.label}>Personas ({members.length})</Text>
        <Input dark label="Nombre y apellido" value={newName} onChangeText={setNewName} placeholder="Ej: Juan Pérez" icon="person-outline" />
        <Input dark label="DNI (recomendado)" value={newDoc} onChangeText={setNewDoc} placeholder="Para que el guardia pueda verificarlo" icon="card-outline" keyboardType="numeric" />
        <TouchableOpacity style={styles.addBtn} onPress={addMember}>
          <Ionicons name="add-circle-outline" size={18} color={COLORS.accent} />
          <Text style={styles.addBtnText}>Agregar a la lista</Text>
        </TouchableOpacity>

        {members.map((m) => (
          <View key={m.key} style={styles.memberRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.memberName}>{m.fullName}</Text>
              <Text style={styles.memberDoc}>{m.documentNumber ? `DNI ${m.documentNumber}` : 'Sin DNI'}</Text>
            </View>
            <Text style={[styles.admittedLabel, { color: m.admitted ? COLORS.success : COLORS.danger }]}>
              {m.admitted ? 'Admitido' : 'No admitido'}
            </Text>
            <Switch
              value={m.admitted}
              onValueChange={(v) => setMembers((p) => p.map((x) => x.key === m.key ? { ...x, admitted: v } : x))}
              trackColor={{ true: COLORS.success, false: COLORS.danger }}
            />
            <TouchableOpacity onPress={() => setMembers((p) => p.filter((x) => x.key !== m.key))} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Ionicons name="trash-outline" size={18} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          </View>
        ))}

        <Button title="Crear lista y generar QR" onPress={handleCreate} loading={saving} style={{ marginTop: 20 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Chip({ label, active, onPress }) {
  return (
    <TouchableOpacity style={[styles.chip, active && styles.chipActive]} onPress={onPress}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  label: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.35)', letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.surfaceBorder },
  chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipText: { fontSize: 13, color: 'rgba(255,255,255,0.6)', fontWeight: '600' },
  chipTextActive: { color: COLORS.primary },
  range: { fontSize: 12, color: COLORS.accent, marginBottom: 18 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginBottom: 14 },
  addBtnText: { color: COLORS.accent, fontWeight: '700', fontSize: 14 },
  memberRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.surface, borderRadius: 12, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: COLORS.surfaceBorder,
  },
  memberName: { fontSize: 14, fontWeight: '700', color: COLORS.white },
  memberDoc: { fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 },
  admittedLabel: { fontSize: 11, fontWeight: '700' },
});
