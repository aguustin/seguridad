const router = require('express').Router();
const { authenticate, requireClient } = require('../middleware/auth');
const clientController = require('../controllers/clientController');
const guestListController = require('../controllers/guestListController');

router.use(authenticate, requireClient);

router.get('/profile', clientController.getMyProfile);
router.post('/location-sharing', clientController.toggleLocationSharing);
router.post('/contact', clientController.updateContact);
router.get('/chat', clientController.getChatMessages);
router.post('/emergency', clientController.sendEmergencyAlert);

// Invitaciones de visita (QR)
router.post('/visit-invitations', clientController.createVisitInvitation);
router.get('/visit-invitations', clientController.getVisitInvitations);

// Listas de invitados (un QR para un grupo de personas)
router.post('/guest-lists', guestListController.createGuestList);
router.get('/guest-lists', guestListController.getMyGuestLists);
router.get('/guest-lists/:id', guestListController.getMyGuestList);
router.patch('/guest-lists/:id/cancel', guestListController.cancelGuestList);
router.post('/guest-lists/:id/members', guestListController.addGuestListMember);
router.patch('/guest-lists/:id/members/:memberId', guestListController.updateGuestListMember);
router.delete('/guest-lists/:id/members/:memberId', guestListController.removeGuestListMember);

module.exports = router;
