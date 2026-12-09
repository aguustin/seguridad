const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Protocolo de actuación sugerido para cada tipo de alerta — un texto corto
 * que el admin define una vez ("qué hacer ante esto") y que se muestra
 * junto a la alerta cuando un admin o un guardia la abre. Uno por tipo
 * (no por barrio ni por alerta individual): alcanza para esta escala y es
 * mucho más simple de mantener que un protocolo por combinación.
 */
const AlertProtocol = sequelize.define('AlertProtocol', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  type: {
    type: DataTypes.ENUM('admin_to_security', 'client_emergency', 'client_to_admin', 'guard_alert'),
    allowNull: false,
  },
  steps: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
}, {
  // Unicidad como índice del modelo y NO como `unique: true` en la
  // columna: con un ENUM, sequelize.sync({alter:true}) arma un
  // "ALTER COLUMN ... TYPE enum UNIQUE" inválido y el backend deja de
  // arrancar a partir del segundo reinicio. Mismo criterio que
  // PatrolCheckpointVisit.
  indexes: [{ unique: true, fields: ['type'] }],
});

module.exports = AlertProtocol;
