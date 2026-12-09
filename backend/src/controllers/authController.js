const jwt = require('jsonwebtoken');
const { Admin, SecurityStaff, Client, Neighborhood } = require('../models');
const faceService = require('../services/faceService');
const auditService = require('../services/auditService');
const { MODEL_BY_ROLE } = require('../middleware/auth');
const { haversineDistanceMeters } = require('../utils/geo');

function generateToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// Radio por defecto (metros) para el check-in/check-out facial por GPS
// desde el celular propio del guardia, cuando el barrio todavía no tiene
// un checkInRadiusMeters configurado — ver Neighborhood.js y
// securityFaceScan más abajo. Esto NO afecta al kiosco fijo (ScannerScreen):
// ese sigue sin pedir ubicación, queda como respaldo tal cual estaba.
const DEFAULT_CHECKIN_RADIUS_METERS = parseInt(process.env.CHECKIN_DEFAULT_RADIUS_METERS, 10) || 150;

// Estos 3 endpoints son públicos (login/registro), así que son el punto
// real de entrada de datos no confiables — antes un `username`/`password`
// que no fuera string (ej. un objeto u array en el JSON) llegaba directo a
// Sequelize y podía terminar en un 500 crudo en vez de un 400 claro.
function isValidCredential(value, maxLength = 100) {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

// ── ADMIN ──────────────────────────────────────────────────────────────────
exports.adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!isValidCredential(username) || !isValidCredential(password)) {
      return res.status(400).json({ error: 'Usuario o contraseña incorrectos' });
    }
    const admin = await Admin.findOne({ where: { username, isActive: true } });
    if (!admin || !(await admin.validatePassword(password))) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }
    const token = generateToken({ id: admin.id, role: 'admin' });
    res.json({ token, user: { id: admin.id, username: admin.username, name: admin.name, role: 'admin' } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.adminRegister = async (req, res) => {
  try {
    // Este endpoint es público a propósito para poder crear el primer
    // administrador del sistema (ver README). Una vez que existe al menos
    // un admin, se cierra: cualquier alta posterior debe hacerse desde el
    // panel (ver adminController.createAdmin, protegido por requireAdmin).
    const existingAdmins = await Admin.count();
    if (existingAdmins > 0) {
      return res.status(403).json({
        error: 'Ya existe un administrador. Pedile a un administrador activo que te cree una cuenta desde el panel.',
      });
    }

    const { username, password, name } = req.body;
    if (!isValidCredential(username) || !isValidCredential(password) || !isValidCredential(name, 150)) {
      return res.status(400).json({ error: 'Usuario, contraseña y nombre son obligatorios' });
    }
    const admin = await Admin.create({ username, password, name });
    const token = generateToken({ id: admin.id, role: 'admin' });
    res.status(201).json({ token, user: { id: admin.id, username: admin.username, name: admin.name, role: 'admin' } });
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(400).json({ error: 'El usuario ya existe' });
    }
    res.status(500).json({ error: err.message });
  }
};

// ── SECURITY STAFF ─────────────────────────────────────────────────────────
// El alta de guardias (creación del registro + extracción del descriptor
// facial) vive ahora en adminController.createSecurityStaff, protegida por
// requireAdmin — ver POST /api/admin/security. Acá solo queda el escaneo
// facial (check-in/check-out), que sigue siendo público porque el
// dispositivo kiosco no tiene sesión.
exports.securityFaceScan = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Se requiere imagen del escaneo facial' });
    }

    const imageBuffer = req.file.buffer;

    // Extraer descriptor de la imagen capturada
    let scannedDescriptor;
    try {
      scannedDescriptor = await faceService.extractDescriptor(imageBuffer);
    } catch (err) {
      return res.status(503).json({ error: 'Servicio de reconocimiento facial no disponible', details: err.message });
    }

    if (!scannedDescriptor) {
      return res.status(400).json({ error: 'No se detectó un rostro en la imagen' });
    }

    // Buscar guardias activos con descriptor facial. Se comparan en memoria
    // acá porque el volumen es bajo (decenas/pocos cientos de guardias por
    // barrio) — no vale la pena traer una librería de vector search para esto.
    const allStaff = await SecurityStaff.findAll({
      where: { isActive: true },
      attributes: ['id', 'firstName', 'lastName', 'faceDescriptor', 'neighborhoodId', 'isOnDuty', 'shiftStart', 'shiftEnd'],
    });

    let matched = null;
    let bestDistance = Infinity;

    for (const staff of allStaff) {
      if (!staff.faceDescriptor) continue;

      const result = faceService.compareDescriptors(scannedDescriptor, staff.faceDescriptor);

      if (result.match && result.distance < bestDistance) {
        bestDistance = result.distance;
        matched = staff;
      }
    }

    if (!matched) {
      // Verificar si hay guardias sin descriptor (recién registrados, WASM todavía procesando)
      const pendingCount = allStaff.filter((s) => !s.faceDescriptor).length;
      const extra = pendingCount > 0
        ? ` (${pendingCount} guardia${pendingCount > 1 ? 's' : ''} con reconocimiento facial pendiente)`
        : '';
      return res.status(404).json({ error: `Rostro no reconocido. Contacte al administrador.${extra}` });
    }

    // ── Geovalla por GPS (solo para el escaneo desde el celular propio del
    // guardia — ver FaceScanScreen.js) ──────────────────────────────────────
    // El kiosco fijo (ScannerScreen.js) nunca manda latitude/longitude en
    // este request — queda como respaldo, sin cambios, sin pedir ubicación.
    // Si llegan coordenadas, significa que el pedido viene del flujo
    // personal y hay que validarlas antes de registrar nada: si no
    // validáramos cuando faltan, cualquiera podría simplemente no mandarlas
    // para saltarse el control.
    const { latitude, longitude } = req.body;
    if (latitude !== undefined || longitude !== undefined) {
      const lat = parseFloat(latitude);
      const lon = parseFloat(longitude);
      if (Number.isNaN(lat) || Number.isNaN(lon)) {
        return res.status(400).json({ error: 'Ubicación GPS inválida. Intentá de nuevo.' });
      }

      const neighborhood = matched.neighborhoodId
        ? await Neighborhood.findByPk(matched.neighborhoodId, {
            attributes: ['latitude', 'longitude', 'checkInRadiusMeters'],
          })
        : null;

      // Si el barrio todavía no tiene coordenadas configuradas (o el
      // guardia no tiene barrio asignado), no hay nada contra qué medir la
      // distancia — se deja pasar en vez de bloquear a todos los guardias
      // por una configuración que le falta cargar a un admin. El kiosco
      // sigue disponible como respaldo en cualquier caso.
      if (neighborhood?.latitude != null && neighborhood?.longitude != null) {
        const radiusMeters = neighborhood.checkInRadiusMeters || DEFAULT_CHECKIN_RADIUS_METERS;
        const distanceMeters = haversineDistanceMeters(lat, lon, neighborhood.latitude, neighborhood.longitude);

        if (distanceMeters > radiusMeters) {
          return res.status(400).json({
            error: `Estás a ${Math.round(distanceMeters)}m del barrio — necesitás estar a ${radiusMeters}m o menos para marcar entrada/salida desde tu celular. Si estás en el barrio, probá desde el kiosco de la entrada.`,
            distanceMeters: Math.round(distanceMeters),
            radiusMeters,
          });
        }
      }
    }

    // Determinar si es ingreso o salida
    const { AttendanceRecord } = require('../models');

    const lastRecord = await AttendanceRecord.findOne({
      where: { securityStaffId: matched.id },
      order: [['createdAt', 'DESC']],
    });

    const isCheckIn = !lastRecord || lastRecord.checkOut !== null;

    if (isCheckIn) {
      // Calcular delay respecto al turno. Bug real detectado al probar
      // (dato ya cargado como "8" en vez de "08:00"): sin el formato
      // "HH:MM" exacto, `m` queda NaN, setHours() devuelve una fecha
      // inválida, y el resultado termina siendo NaN — Postgres lo rechaza
      // con un 500 crudo ("invalid input syntax for type integer") en vez
      // de simplemente no calcular la demora. Se valida que h/m sean
      // números reales antes de usarlos.
      let delayMinutes = 0;
      if (matched.shiftStart) {
        const [h, m] = matched.shiftStart.split(':').map(Number);
        // Number.isNaN(undefined) da false (no es "NaN", es "undefined") —
        // un shiftStart sin ":" (ej. "8" en vez de "08:00") deja a `m` como
        // undefined y se cuela igual. Number.isFinite() sí lo filtra.
        if (Number.isFinite(h) && Number.isFinite(m)) {
          const shiftStartToday = new Date();
          shiftStartToday.setHours(h, m, 0, 0);
          delayMinutes = Math.max(0, Math.round((new Date() - shiftStartToday) / 60000));
        }
      }

      const record = await AttendanceRecord.create({
        securityStaffId: matched.id,
        neighborhoodId: matched.neighborhoodId,
        checkIn: new Date(),
        checkInDelayMinutes: delayMinutes,
      });

      const token = generateToken({
        id: matched.id,
        role: 'security',
        neighborhoodId: matched.neighborhoodId,
      });

      // Nota de entrega de turno dejada por el último guardia que cerró
      // turno en este mismo barrio (ver securityController.setHandoverNote).
      // Acotado a las últimas 24h para no mostrar una nota vieja de hace
      // una semana si nadie dejó una más reciente.
      let handoverNote = null;
      if (matched.neighborhoodId) {
        const { Op } = require('sequelize');
        const lastClosed = await AttendanceRecord.findOne({
          where: {
            neighborhoodId: matched.neighborhoodId,
            checkOut: { [Op.ne]: null },
            handoverNote: { [Op.ne]: null },
            createdAt: { [Op.gte]: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          },
          order: [['checkOut', 'DESC']],
        });
        handoverNote = lastClosed?.handoverNote || null;
      }

      res.json({
        action: 'check_in',
        message: `Bienvenido ${matched.firstName} ${matched.lastName}`,
        time: new Date(),
        delayMinutes,
        handoverNote,
        record,
        token,
        staff: { id: matched.id, role: 'security', firstName: matched.firstName, lastName: matched.lastName, neighborhoodId: matched.neighborhoodId },
      });
    } else {
      // Check out
      await AttendanceRecord.update(
        { checkOut: new Date() },
        { where: { id: lastRecord.id } }
      );

      res.json({
        action: 'check_out',
        message: `Hasta pronto, ${matched.firstName} ${matched.lastName}`,
        time: new Date(),
        record: { ...lastRecord.toJSON(), checkOut: new Date() },
        staff: { id: matched.id, firstName: matched.firstName, lastName: matched.lastName, neighborhoodId: matched.neighborhoodId },
      });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ── CLIENT ─────────────────────────────────────────────────────────────────
exports.clientLogin = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!isValidCredential(username) || !isValidCredential(password)) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }
    const client = await Client.findOne({
      where: { username, isActive: true },
      include: [{ association: 'neighborhood', attributes: ['id', 'name'] }],
    });

    if (!client || !(await client.validatePassword(password))) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }

    const token = generateToken({
      id: client.id,
      role: 'client',
      neighborhoodId: client.neighborhoodId,
    });

    res.json({
      token,
      user: {
        id: client.id,
        username: client.username,
        firstName: client.firstName,
        lastName: client.lastName,
        profilePhoto: client.profilePhoto,
        neighborhood: client.neighborhood,
        role: 'client',
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ── CAMBIO DE CONTRASEÑA (compartido admin/client) ──────────────────────────
// Admin y Client tienen exactamente la misma estructura de credencial
// (campo `password`, hook beforeUpdate que hashea con bcrypt, método
// `validatePassword`) — reutilizar un único endpoint evita duplicar la
// misma lógica dos veces. SecurityStaff no tiene contraseña: se autentica
// por reconocimiento facial (ver securityFaceScan), así que queda afuera.
//
// El usuario a modificar sale siempre de `req.user` (puesto por el
// middleware `authenticate` a partir del JWT verificado) — nunca de un id
// en el body/params, para que no sea posible cambiarle la contraseña a
// otra cuenta.
exports.changePassword = async (req, res) => {
  try {
    const { role, id } = req.user;

    if (role === 'security') {
      return res.status(400).json({
        error: 'Los guardias no usan contraseña — se autentican por reconocimiento facial',
      });
    }
    const Model = MODEL_BY_ROLE[role];
    if (!Model) return res.status(403).json({ error: 'Rol no reconocido' });

    const { currentPassword, newPassword } = req.body;
    if (!isValidCredential(currentPassword) || !isValidCredential(newPassword)) {
      return res.status(400).json({ error: 'La contraseña actual y la nueva contraseña son obligatorias' });
    }
    // Misma regla mínima que ya usa el registro de administradores
    // (RegisterAdminScreen: "Mínimo 6 caracteres") — no se inventa una
    // política nueva de complejidad (mayúsculas/símbolos/etc.).
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres' });
    }

    const account = await Model.findByPk(id);
    if (!account) return res.status(404).json({ error: 'Cuenta no encontrada' });

    const valid = await account.validatePassword(currentPassword);
    if (!valid) return res.status(401).json({ error: 'La contraseña actual es incorrecta' });

    // El hook beforeUpdate de cada modelo hashea automáticamente — mismo
    // mecanismo (bcrypt, costo 10) que ya usa el registro/alta.
    account.password = newPassword;
    await account.save();

    // Auditoría solo para admin: AuditLog.actorId tiene una FK real a la
    // tabla Admins (ver models/AuditLog.js) — auditar acá un cambio hecho
    // por un Client violaría esa FK. Ampliarla a un actor polimórfico es
    // un cambio de esquema que no corresponde decidir en este bloque
    // (ver resumen de la etapa: queda documentado como pendiente).
    if (role === 'admin') {
      await auditService.log({
        actorId: id,
        actorRole: 'admin',
        action: 'admin.change_password',
        entityType: 'Admin',
        entityId: id,
      });
    }

    res.json({ message: 'Contraseña actualizada correctamente' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
