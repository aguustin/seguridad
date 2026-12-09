const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Lista de invitados de un propietario (ej. "Cumpleaños de Sofía"). Un
 * solo QR para toda la lista — a diferencia de VisitInvitation (una
 * persona, un solo uso), este QR se escanea muchas veces: una por cada
 * invitado que va llegando. Lo que se consume no es el QR sino cada
 * persona de la lista (GuestListMember.enteredAt), que puede entrar una
 * sola vez.
 *
 * El QR solo codifica el id (mismo criterio que VisitInvitation: un
 * puntero opaco, toda la validación vive en el servidor). Como el QR se
 * reenvía por WhatsApp y puede circular, la vigencia es obligatoria
 * (startsAt/expiresAt) y el control real está en que cada nombre entra
 * una sola vez y el guardia lo confirma a mano (idealmente contra el DNI).
 */
const GuestList = sequelize.define('GuestList', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  neighborhoodId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'Neighborhoods', key: 'id' },
  },
  createdByClientId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: { model: 'Clients', key: 'id' },
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  startsAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  expiresAt: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  // El propietario puede cancelar la lista antes de que venza (ej. se
  // suspendió el evento) — el QR deja de funcionar al instante.
  isActive: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
});

module.exports = GuestList;
