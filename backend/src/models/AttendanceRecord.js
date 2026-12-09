const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const AttendanceRecord = sequelize.define('AttendanceRecord', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  securityStaffId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'SecurityStaffs',
      key: 'id',
    },
  },
  neighborhoodId: {
    type: DataTypes.UUID,
    references: {
      model: 'Neighborhoods',
      key: 'id',
    },
  },
  checkIn: {
    type: DataTypes.DATE,
    allowNull: false,
  },
  checkOut: {
    type: DataTypes.DATE,
  },
  // Diferencia en minutos respecto al turno programado (positivo = tarde)
  checkInDelayMinutes: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  notes: {
    type: DataTypes.TEXT,
  },
  // Nota de entrega de turno: lo que el guardia quiere que sepa el próximo
  // guardia que haga check-in en el mismo barrio (ej. "ronda del sector sur
  // pendiente", "portón trasero con la traba floja"). Se puede completar en
  // cualquier momento del turno (no solo al cerrar), y se muestra al
  // siguiente guardia que entra — ver authController.securityFaceScan y
  // securityController.setHandoverNote.
  handoverNote: {
    type: DataTypes.TEXT,
  },
});

module.exports = AttendanceRecord;
