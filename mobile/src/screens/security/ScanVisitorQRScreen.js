import { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { COLORS } from '../../config/constants';
import { useQRScanner } from '../../hooks/useQRScanner';
import { SCAN_STATUS } from '../../hooks/useFaceScanner';
import QRScannerCamera from '../../components/QRScannerCamera';
import { scanVisitInvitation, scanGuestList } from '../../services/api';

// El QR nunca contiene los datos de la visita, solo una referencia — ver
// clientController.createVisitInvitation y guestListController. El
// prefijo permite descartar de entrada cualquier QR ajeno al sistema (una
// URL, un QR de WiFi, etc.) sin ni siquiera llamar al backend.
const INVITE_PREFIX = 'visit-invite:';
const GUEST_LIST_PREFIX = 'guest-list:';

// Un solo escáner para los dos tipos de QR de visita: el guardia no tiene
// por qué saber si le muestran una invitación individual o la de una
// lista. Al hook se le pasa prefijo vacío y el ruteo se hace acá.
async function scanAnyVisitQR(rawValue) {
  if (rawValue.startsWith(INVITE_PREFIX)) {
    return scanVisitInvitation(rawValue.slice(INVITE_PREFIX.length));
  }
  if (rawValue.startsWith(GUEST_LIST_PREFIX)) {
    return scanGuestList(rawValue.slice(GUEST_LIST_PREFIX.length));
  }
  // Mismo formato de error que un rechazo del backend, así el hook lo
  // muestra igual.
  const err = new Error('QR ajeno');
  err.response = { data: { error: 'Este QR no corresponde a una invitación de visita' } };
  throw err;
}

/**
 * Escanea el QR de una invitación de visita (individual o lista de
 * invitados). Invitación individual: registra el ingreso automáticamente.
 * Lista: abre la lista para que el guardia elija a quién deja entrar.
 * El formulario manual de VisitsScreen sigue existiendo sin cambios.
 */
export default function ScanVisitorQRScreen({ navigation }) {
  const isFocused = useIsFocused();
  const { device, hasPermission, requestPermission, codeScanner, status, result, reset } = useQRScanner({
    prefix: '',
    mismatchMessage: 'Este QR no corresponde a una invitación de visita',
    scan: scanAnyVisitQR,
  });

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, []);

  // Una lista no se "registra" sola: hay que elegir a la persona.
  useEffect(() => {
    if (result?.ok && result.data?.kind === 'guest_list') {
      navigation.navigate('GuestListCheck', { list: result.data });
      reset();
    }
  }, [result]);

  if (!hasPermission || !device) {
    return (
      <View style={styles.centeredView}>
        <ActivityIndicator color={COLORS.accent} size="large" />
        <Text style={styles.permTitle}>
          {!hasPermission ? 'Esperando permiso de cámara...' : 'Cámara no disponible'}
        </Text>
      </View>
    );
  }

  const isProcessing = status === SCAN_STATUS.PROCESSING;
  const isSuccess = result?.ok && result.data?.kind !== 'guest_list';
  const isError = !!result && !result.ok;

  let headline = 'Apuntá al QR de la invitación o de la lista';
  if (isProcessing) headline = 'Procesando...';
  else if (isSuccess) headline = `Ingreso registrado: ${result.data?.visitorName || ''}`;
  else if (isError) headline = result.message || 'QR inválido';

  const accent = isSuccess ? COLORS.success : isError ? COLORS.danger : COLORS.accent;

  return (
    <View style={styles.container}>
      <QRScannerCamera
        device={device}
        isActive={isFocused && status === SCAN_STATUS.WAITING}
        codeScanner={codeScanner}
      />

      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color={COLORS.white} />
          </TouchableOpacity>
          <Text style={styles.topTitle}>Escanear invitación</Text>
        </View>

        <View style={styles.center} pointerEvents="none">
          <View style={[styles.frame, { borderColor: accent }]}>
            {isProcessing
              ? <ActivityIndicator color={accent} size="large" />
              : <Ionicons
                  name={isSuccess ? 'checkmark-circle' : isError ? 'alert-circle' : 'qr-code-outline'}
                  size={64}
                  color={accent}
                />}
          </View>
          <Text style={styles.headline}>{headline}</Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            {status === SCAN_STATUS.WAITING ? 'Escaneando automáticamente...' : ' '}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  centeredView: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    gap: 14, backgroundColor: COLORS.primary, padding: 32,
  },
  permTitle: { fontSize: 15, fontWeight: '600', color: COLORS.white, textAlign: 'center' },

  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingTop: 52, paddingHorizontal: 20, paddingBottom: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  backBtn: { padding: 4 },
  topTitle: { fontSize: 16, fontWeight: '800', color: COLORS.white },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 24, paddingHorizontal: 32 },
  frame: {
    width: 220, height: 220, borderRadius: 20, borderWidth: 3,
    justifyContent: 'center', alignItems: 'center',
  },
  headline: { fontSize: 18, fontWeight: '800', color: COLORS.white, textAlign: 'center' },

  footer: {
    alignItems: 'center', paddingBottom: 40, paddingTop: 16,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  footerText: { fontSize: 11, color: 'rgba(255,255,255,0.35)', letterSpacing: 0.5 },
});
