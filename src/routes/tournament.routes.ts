import { Router } from 'express';
import { TournamentController } from '../controllers/tournament.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();
const tournamentController = new TournamentController();

// Public routes
router.get('/public', (req, res) => tournamentController.getPublicTournaments(req, res));
router.get('/:id', (req, res) => tournamentController.getTournamentById(req, res));

// Protected routes
router.post('/create', authenticate, (req, res) => tournamentController.createTournament(req, res));
router.post('/join', authenticate, (req, res) => tournamentController.joinTournament(req, res));
router.post('/:id/leave', authenticate, (req, res) => tournamentController.leaveTournament(req, res));
router.get('/my/history', authenticate, (req, res) => tournamentController.getUserTournaments(req, res));
// Add this route
router.post('/:id/start', authenticate, (req, res) => tournamentController.startTournament(req, res));

export default router;