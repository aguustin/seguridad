import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { getAlertProtocols, updateAlertProtocol } from '../../services/api';
import Input from '../../components/Input';
import Button from '../../components/Button';
import { COLORS } from '../../config/constants';

// Solo los dos tipos que representan un incidente a atender — los otros
// (admin_to_security, client_to_admin) son mensajes, no emergencias.
const TYPES = [
  { type: 'client_emergency', label: 'Emergencia de vecino (botón de pánico)' },
  { type: 'guard_alert',      label: 'Alerta enviada por un guardia' },
];

/**
 * Protocolos de actuación: qué hacer ante cada tipo de alerta. Se muestran
 * junto a la alerta cuando un admin o un guardia la abre.
 */
export default function AlertProtocolsScreen() {
  const [steps, setSteps] = useState({});
  const [saving, setSaving] = useState(null);

  useEffect(() => {
    getAlertProtocols()
      .then(({ data }) => setSteps(Object.fromEntries(data.map((p) => [p.type, p.steps]))))
      .catch(() => {});
  }, []);

  async function save(type) {
    if (!steps[type]?.trim()) return Alert.alert('Error', 'El protocolo no puede estar vacío');
    setSaving(type);
    try {
      await updateAlertProtocol(type, steps[type]);
      Alert.alert('Guardado', 'Protocolo actualizado');
    } catch (err) {
      Alert.alert('Error', err.response?.data?.error || err.message);
    } finally {
      setSaving(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.primaryDark }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Escribí los pasos a seguir ante cada tipo de alerta. Se le muestran al admin y al guardia cuando abren la alerta.
        </Text>
        {TYPES.map(({ type, label }) => (
          <View key={type} style={styles.block}>
            <Text style={styles.label}>{label}</Text>
            <Input
              dark
              multiline
              value={steps[type] || ''}
              onChangeText={(v) => setSteps((p) => ({ ...p, [type]: v }))}
              placeholder={'1. Llamar al vecino\n2. Enviar al guardia más cercano\n3. ...'}
              style={{ minHeight: 120 }}
            />
            <Button title="Guardar" onPress={() => save(type)} loading={saving === type} />
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  intro:   { fontSize: 13, color: 'rgba(255,255,255,0.5)', marginBottom: 20, lineHeight: 19 },
  block:   { marginBottom: 28 },
  label:   { fontSize: 11, fontWeight: '700', color: COLORS.accent, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 8 },
});
