/**
 * guestListController.js
 *
 * Listas de invitados: el propietario arma un grupo de personas bajo su
 * nombre, marca a cada una como admitida o no, y comparte UN QR. El
 * guardia escanea ese QR, ve la lista completa con el estado de cada
 * persona, y registra el ingreso de la que tiene enfrente.
 *
 * Diferencias deliberadas con VisitInvitation (QR individual):
 *  - el QR NO es de un solo uso (lo usan todos los invitados); lo que se
 *    consume es cada persona: entra una sola vez (enteredAt).
 *  - cada ingreso genera su propia Visit, igual que cualquier otra visita,
 *    así aparece en el historial, el Centro de Control y las estadísticas.
 *  - el estado "no admitido" lo ve solo el guardia (el endpoint de escaneo
 *    requiere sesión de guardia), nunca el invitado.
 */
const QRCode = require('qrcode');
const sequelize = require('../config/database');
const { GuestList, GuestListMember, Client, Visit } = require('../models');
const { sendPushNotification } = require('../services/notificationService');

const QR_PREFIX = 'guest-list:';

// Vigencia máxima de una lista: suficiente para un evento o un fin de
// semana largo, pero acotada — el QR circula por WhatsApp y no debería
// servir para siempre si alguien lo reenvía.
const MAX_LIST_DURATION_DAYS = 30;

// Mismo prefijo que securityController.scanVisitInvitation: así los
// ingresos por lista cuentan como "vía QR" en Estadísticas (ver
// statisticsController.QR_AUTHORIZED_BY_PREFIX) sin cambiar ese cálculo.
const AUTHORIZED_BY_PREFIX = 'Invitación QR';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanMember(m) {
  const fullName = typeof m?.fullName === 'string' ? m.fullName.trim() : '';
  if (!fullName) return null;
  const documentNumber = typeof m.documentNumber === 'string' && m.documentNumber.trim()
    ? m.documentNumber.trim()
    : null;
  return { fullName, documentNumber, admitted: m.admitted !== false };
}

function listStatus(list, now = new Date()) {
  if (!list.isActive) return 'cancelled';
  if (list.expiresAt <= now) return 'expired';
  if (list.startsAt > now) return 'upcoming';
  return 'active';
}

async function serializeForOwner(list) {
  const status = listStatus(list);
  const members = [...(list.members || [])].sort((a, b) => a.createdAt - b.createdAt);
  return {
    id: list.id,
    name: list.name,
    startsAt: list.startsAt,
    expiresAt: list.expiresAt,
    status,
    members: members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      documentNumber: m.documentNumber,
      admitted: m.admitted,
      enteredAt: m.enteredAt,
    })),
    // El QR se recalcula al vuelo (solo codifica el id) y solo mientras
    // la lista sirve — mismo criterio que getVisitInvitations.
    qrDataUrl: status === 'active' || status === 'upcoming'
      ? await QRCode.toDataURL(`${QR_PREFIX}${list.id}`, { margin: 1, width: 300 })
      : null,
  };
}

async function findOwnList(req, id) {
  if (!UUID_RE.test(id)) return null;
  return GuestList.findOne({
    where: { id, createdByClientId: req.user.id },
    include: [{ association: 'members' }],
  });
}

// ── PROPIETARIO (cliente) ────────────────────────────────────────────────────

exports.createGuestList = async (req, res) => {
  try {
    const { name, startsAt, expiresAt, members } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Poné un nombre a la lista (ej. "Cumpleaños de Sofía")' });
    }

    const start = startsAt ? new Date(startsAt) : new Date();
    const end = new Date(expiresAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Fechas de vigencia inválidas' });
    }
    if (end <= new Date()) return res.status(400).json({ error: 'La lista tiene que vencer en el futuro' });
    if (end <= start) return res.status(400).json({ error: 'La fecha de vencimiento tiene que ser posterior al inicio' });
    if (end - start > MAX_LIST_DURATION_DAYS * 24 * 60 * 60 * 1000) {
      return res.status(400).json({ error: `Una lista puede durar como máximo ${MAX_LIST_DURATION_DAYS} días` });
    }

    const cleanMembers = (Array.isArray(members) ? members : []).map(cleanMember).filter(Boolean);
    if (cleanMembers.length === 0) {
      return res.status(400).json({ error: 'Agregá al menos una persona a la lista' });
    }

    const client = await Client.findByPk(req.user.id, { attributes: ['neighborhoodId'] });
    if (!client?.neighborhoodId) {
      return res.status(400).json({ error: 'Todavía no fuiste asignado a un barrio' });
    }

    const list = await sequelize.transaction(async (t) => {
      const created = await GuestList.create({
        neighborhoodId: client.neighborhoodId,
        createdByClientId: req.user.id,
        name: name.trim(),
        startsAt: start,
        expiresAt: end,
      }, { transaction: t });
      await GuestListMember.bulkCreate(
        cleanMembers.map((m) => ({ ...m, guestListId: created.id })),
        { transaction: t }
      );
      return created;
    });

    const full = await findOwnList(req, list.id);
    res.status(201).json(await serializeForOwner(full));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getMyGuestLists = async (req, res) => {
  try {
    const lists = await GuestList.findAll({
      where: { createdByClientId: req.user.id },
      include: [{ association: 'members' }],
      order: [['createdAt', 'DESC']],
      limit: 30,
    });
    res.json(await Promise.all(lists.map(serializeForOwner)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getMyGuestList = async (req, res) => {
  try {
    const list = await findOwnList(req, req.params.id);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    res.json(await serializeForOwner(list));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.addGuestListMember = async (req, res) => {
  try {
    const list = await findOwnList(req, req.params.id);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    const status = listStatus(list);
    if (status === 'cancelled' || status === 'expired') {
      return res.status(400).json({ error: 'Esta lista ya no está vigente' });
    }
    const member = cleanMember(req.body);
    if (!member) return res.status(400).json({ error: 'El nombre es obligatorio' });

    await GuestListMember.create({ ...member, guestListId: list.id });
    res.status(201).json(await serializeForOwner(await findOwnList(req, list.id)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.updateGuestListMember = async (req, res) => {
  try {
    const list = await findOwnList(req, req.params.id);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    const member = list.members.find((m) => m.id === req.params.memberId);
    if (!member) return res.status(404).json({ error: 'Persona no encontrada en la lista' });
    if (member.enteredAt) {
      return res.status(400).json({ error: 'Esta persona ya ingresó — no se puede modificar' });
    }

    const updates = {};
    if (typeof req.body.admitted === 'boolean') updates.admitted = req.body.admitted;
    if (req.body.fullName !== undefined) {
      const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      if (!fullName) return res.status(400).json({ error: 'El nombre no puede quedar vacío' });
      updates.fullName = fullName;
    }
    if (req.body.documentNumber !== undefined) {
      updates.documentNumber = typeof req.body.documentNumber === 'string' && req.body.documentNumber.trim()
        ? req.body.documentNumber.trim()
        : null;
    }

    await member.update(updates);
    res.json(await serializeForOwner(await findOwnList(req, list.id)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.removeGuestListMember = async (req, res) => {
  try {
    const list = await findOwnList(req, req.params.id);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    const member = list.members.find((m) => m.id === req.params.memberId);
    if (!member) return res.status(404).json({ error: 'Persona no encontrada en la lista' });
    // Si ya entró, su Visit referencia este registro y es parte del
    // historial — en vez de borrar, que la marque como no admitida.
    if (member.enteredAt) {
      return res.status(400).json({ error: 'Esta persona ya ingresó — no se puede quitar de la lista' });
    }
    await member.destroy();
    res.json(await serializeForOwner(await findOwnList(req, list.id)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.cancelGuestList = async (req, res) => {
  try {
    const list = await findOwnList(req, req.params.id);
    if (!list) return res.status(404).json({ error: 'Lista no encontrada' });
    await list.update({ isActive: false });
    res.json(await serializeForOwner(list));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// ── GUARDIA ──────────────────────────────────────────────────────────────────

// Mismas validaciones que scanVisitInvitation (barrio, propietario activo,
// vigencia), más las propias de una lista (cancelada / todavía no empezó).
async function loadListForGuard(req, id) {
  if (!req.user.neighborhoodId) {
    return { error: { status: 400, body: { error: 'Todavía no fuiste asignado a un barrio' } } };
  }
  if (!id || !UUID_RE.test(id)) {
    return { error: { status: 404, body: { error: 'Lista no encontrada' } } };
  }
  const list = await GuestList.findByPk(id, {
    include: [
      { association: 'members' },
      { association: 'createdBy', attributes: ['id', 'firstName', 'lastName', 'contact', 'isActive', 'expoPushToken'] },
    ],
  });
  if (!list) return { error: { status: 404, body: { error: 'Lista no encontrada' } } };
  if (list.neighborhoodId !== req.user.neighborhoodId) {
    return { error: { status: 400, body: { error: 'Esta lista no pertenece a tu barrio' } } };
  }
  if (!list.createdBy?.isActive) {
    return { error: { status: 400, body: { error: 'El propietario que creó esta lista ya no está activo' } } };
  }
  const status = listStatus(list);
  if (status === 'cancelled') return { error: { status: 400, body: { error: 'El propietario canceló esta lista' } } };
  if (status === 'expired') return { error: { status: 400, body: { error: 'Esta lista venció' } } };
  if (status === 'upcoming') {
    return {
      error: {
        status: 400,
        body: { error: `Esta lista recién es válida desde el ${list.startsAt.toLocaleString('es-AR')}` },
      },
    };
  }
  return { list };
}

function serializeForGuard(list) {
  const members = [...list.members].sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  return {
    kind: 'guest_list',
    id: list.id,
    name: list.name,
    expiresAt: list.expiresAt,
    owner: {
      name: `${list.createdBy.firstName} ${list.createdBy.lastName}`,
      contact: list.createdBy.contact || null,
    },
    members: members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      documentNumber: m.documentNumber,
      admitted: m.admitted,
      enteredAt: m.enteredAt,
    })),
  };
}

exports.scanGuestList = async (req, res) => {
  try {
    const found = await loadListForGuard(req, req.body.guestListId);
    if (found.error) return res.status(found.error.status).json(found.error.body);
    res.json(serializeForGuard(found.list));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.registerGuestEntry = async (req, res) => {
  try {
    const found = await loadListForGuard(req, req.params.id);
    if (found.error) return res.status(found.error.status).json(found.error.body);
    const { list } = found;

    const member = list.members.find((m) => m.id === req.params.memberId);
    if (!member) return res.status(404).json({ error: 'Esa persona no está en la lista' });
    if (!member.admitted) {
      return res.status(400).json({ error: 'El propietario marcó a esta persona como NO admitida' });
    }

    // Reclamo atómico del ingreso: si dos guardias tocan a la misma
    // persona casi al mismo tiempo, solo uno gana (el UPDATE condicionado
    // a enteredAt NULL). Recién después se crea la visita.
    const [claimed] = await GuestListMember.update(
      { enteredAt: new Date() },
      { where: { id: member.id, enteredAt: null } }
    );
    if (claimed === 0) {
      const fresh = await GuestListMember.findByPk(member.id);
      return res.status(400).json({
        error: `${member.fullName} ya ingresó el ${fresh.enteredAt.toLocaleString('es-AR')}`,
      });
    }

    const owner = list.createdBy;
    const visit = await Visit.create({
      neighborhoodId: req.user.neighborhoodId,
      registeredByStaffId: req.user.id,
      visitorName: member.fullName,
      visitorDocument: member.documentNumber,
      destinationClientId: owner.id,
      authorizedBy: `${AUTHORIZED_BY_PREFIX} — lista "${list.name}" de ${owner.firstName} ${owner.lastName}`,
      entryAt: new Date(),
    });
    await GuestListMember.update({ visitId: visit.id }, { where: { id: member.id } });

    const io = req.app.get('io');
    if (io) io.to('role:admin').emit('visit_registered', visit.toJSON());

    if (owner.expoPushToken) {
      await sendPushNotification(
        owner.expoPushToken,
        '🚪 Llegó un invitado',
        `${member.fullName} ingresó (lista "${list.name}")`,
        { type: 'visit_arrived' }
      );
    }

    // Devuelve la lista actualizada para que la pantalla del guardia la
    // refresque sin otra llamada.
    const refreshed = await loadListForGuard(req, list.id);
    res.status(201).json({ visit, list: refreshed.list ? serializeForGuard(refreshed.list) : null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
