import * as FileSystem from 'expo-file-system/legacy';

/**
 * Comparte la imagen de un QR (data URL PNG) con las apps del teléfono
 * (WhatsApp, etc.). expo-sharing es un módulo nativo: si el build
 * instalado en el teléfono todavía no lo incluye, el require falla al
 * importarse — por eso se carga recién acá, adentro de un try, y la
 * función devuelve false para que la pantalla muestre la alternativa
 * (captura de pantalla) en vez de romper.
 *
 * @returns {Promise<boolean>} true si se abrió el diálogo de compartir.
 */
export async function shareQrImage(qrDataUrl, fileName = 'invitacion') {
  let Sharing;
  try {
    Sharing = require('expo-sharing');
    if (!(await Sharing.isAvailableAsync())) return false;
  } catch {
    return false;
  }

  const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, '');
  const safeName = fileName.replace(/[^a-z0-9-_]+/gi, '_').slice(0, 40) || 'invitacion';
  const uri = `${FileSystem.cacheDirectory}${safeName}.png`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Compartir invitación' });
  return true;
}
