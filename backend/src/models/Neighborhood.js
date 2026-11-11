const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Neighborhood = sequelize.define('Neighborhood', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  address: {
    type: DataTypes.STRING,
  },
  description: {
    type: DataTypes.TEXT,
  },
  latitude: {
    // DOUBLE, no FLOAT: estandariza con SecurityStaff/Client/Alert/
    // LocationPoint/PatrolCheckpoint, que ya usaban DOUBLE (era el único
    // modelo con lat/lng en FLOAT).
    type: DataTypes.DOUBLE,
    allowNull: true,
  },
  longitude: {
    type: DataTypes.DOUBLE,
    allowNull: true,
  },
  // Radio (en metros) dentro del cual un guardia tiene que estar, según su
  // GPS, para poder marcar entrada/salida facial desde su propio celular
  // (ver authController.securityFaceScan). null = todavía no configurado
  // por un admin — en ese caso se usa un valor fijo por defecto
  // (CHECKIN_DEFAULT_RADIUS_METERS), pero el campo queda editable para
  // cuando haga falta ajustarlo barrio por barrio (hay barrios de
  // tamaños muy distintos).
  checkInRadiusMeters: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
});

module.exports = Neighborhood;
