const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Una persona dentro de una lista de invitados. `admitted` lo decide el
 * propietario (puede cambiarlo cuando quiera, incluso con el QR ya
 * compartido); `enteredAt`/`visitId` los completa el guardia al
 * registrar el ingreso, y a partir de ahí esa persona no puede volver a
 * entrar con la misma lista.
 */
const GuestListMember = sequelize.define('GuestListMember', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  guestListId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'GuestLists', key: 'id' },
  },
  fullName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  // Opcional, pero recomendado: sin DNI el guardia solo puede confiar en
  // el nombre que le dicen en la puerta.
  documentNumber: {
    type: DataTypes.STRING,
  },
  admitted: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
  enteredAt: {
    type: DataTypes.DATE,
  },
  visitId: {
    type: DataTypes.UUID,
    references: { model: 'Visits', key: 'id' },
  },
});

module.exports = GuestListMember;
