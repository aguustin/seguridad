/**
 * Distancia entre dos coordenadas GPS, en metros (fórmula de Haversine).
 * Compartida entre la validación de checkpoints de ronda
 * (securityController.registerCheckpointVisit) y la geovalla de check-in
 * facial por GPS (authController.securityFaceScan) — antes vivía solo en
 * securityController.js, duplicarla hubiera sido fácil de desincronizar.
 */
function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const EARTH_RADIUS_M = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

module.exports = { haversineDistanceMeters };
