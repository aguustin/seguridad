// URL del backend — viene de EXPO_PUBLIC_API_URL (Expo inyecta cualquier
// variable con el prefijo EXPO_PUBLIC_ directamente en el bundle del
// cliente). Se define:
//   - En local: en mobile/.env.local (gitignoreado), junto a GOOGLE_MAPS_API.
//     Hoy en desarrollo esto apunta a un túnel de ngrok efímero (ver
//     DEV_SETUP.md) porque el teléfono de prueba no tiene conectividad LAN
//     con la PC — la URL cambia cada vez que se reinicia el túnel, hay que
//     actualizar .env.local (NO este archivo) y recargar la app.
//   - En producción/preview: como variable de entorno del proyecto en EAS
//     (`eas env:create production --name EXPO_PUBLIC_API_URL --value
//     https://api.tudominio.com --visibility plaintext`), apuntando al
//     dominio real del servidor.
// El fallback a localhost solo sirve para que el bundle no rompa si a
// alguien se le olvida configurar la variable — no es utilizable desde un
// dispositivo físico.
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://192.168.220.59:3000';

export const API_URL = `${API_BASE_URL}/api`;
export const SOCKET_URL = API_BASE_URL;
export const UPLOADS_URL = `${API_BASE_URL}/uploads`;

export const COLORS = {
  // ── Brand ─────────────────────────────────────────────
  primary:       '#000000',   // negro puro - color principal de marca
  primaryDark:   '#0a0a0a',   // fondo oscuro principal
  primaryLight:  '#1a1a1a',   // superficies secundarias oscuras
  surface:       '#111111',   // cards sobre fondo oscuro
  surfaceBorder: '#2a2a2a',   // bordes sobre fondo oscuro

  accent:        '#fcd34d',   // dorado ámbar - acento de marca
  accentDark:    '#d97706',   // ámbar oscuro para estados presionados
  accentLight:   '#fef9e7',   // fondo suave ámbar para badges/highlights

  // ── Semánticos ────────────────────────────────────────
  success:       '#22c55e',
  successLight:  '#dcfce7',
  danger:        '#ef4444',
  dangerLight:   '#fee2e2',
  warning:       '#f97316',
  warningLight:  '#fff7ed',
  info:          '#3b82f6',
  infoLight:     '#eff6ff',

  // ── Neutros ───────────────────────────────────────────
  white:         '#ffffff',
  background:    '#f5f5f3',   // fondo claro principal (levemente cálido)
  cardBg:        '#ffffff',
  border:        '#e5e5e5',
  borderDark:    '#d4d4d4',

  // ── Texto ─────────────────────────────────────────────
  textPrimary:   '#0a0a0a',
  textSecondary: '#6b7280',
  textLight:     '#9ca3af',
  textOnDark:    '#ffffff',
  textOnAccent:  '#000000',   // texto sobre el dorado
};
