import { Request, Response } from 'express';
import { TournamentService } from '../services/tournament.service';
import { gameService } from '../services/game.service';
import prisma from '../config/database';

const tournamentService = new TournamentService();

export class TournamentController {
  // Create tournament (private room)
  async createTournament(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const { name, entryFee, maxPlayers, minPlayers } = req.body;

      if (!name || entryFee === undefined || !maxPlayers) {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      if (maxPlayers < 5 || maxPlayers > 100) {
        res.status(400).json({ error: 'Max players must be between 5 and 100' });
        return;
      }

      const tournament = await tournamentService.createTournament(req.user.userId, {
        name,
        entryFee,
        maxPlayers,
        minPlayers: minPlayers || 5,
        isPrivate: true,
      });

      res.status(201).json(tournament);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  // Join tournament
  async joinTournament(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const { tournamentId, roomCode } = req.body;

      if (!tournamentId && !roomCode) {
        res.status(400).json({ error: 'Tournament ID or room code required' });
        return;
      }

      const tournament = await tournamentService.joinTournament(req.user.userId, {
        tournamentId,
        roomCode,
      });

      res.status(200).json(tournament);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  // Get public tournaments
  async getPublicTournaments(req: Request, res: Response): Promise<void> {
    try {
      const tournaments = await tournamentService.getPublicTournaments();
      res.status(200).json(tournaments);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // Get tournament by ID
  async getTournamentById(req: Request, res: Response): Promise<void> {
    try {
      const id = req.params.id as string;
      const tournament = await tournamentService.getTournamentById(id);
      res.status(200).json(tournament);
    } catch (error: any) {
      res.status(404).json({ error: error.message });
    }
  }

  // Get user's tournament history
  async getUserTournaments(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const tournaments = await tournamentService.getUserTournaments(req.user.userId);
      res.status(200).json(tournaments);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // Leave tournament
  async leaveTournament(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const id = req.params.id as string;
      const result = await tournamentService.leaveTournament(req.user.userId, id);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(400).json({ error: error.message });
    }
  }

  async startTournament(req: Request, res: Response): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { id } = req.params;

    // Check if user is creator
    const tournament = await prisma.tournament.findUnique({
      where: { id: id as string },
    });

    if (!tournament) {
      res.status(404).json({ error: 'Tournament not found' });
      return;
    }

    if (tournament.createdBy !== req.user.userId) {
      res.status(403).json({ error: 'Only tournament creator can start' });
      return;
    }

    await gameService.startTournament(id as string);
    res.status(200).json({ message: 'Tournament started' });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
}
}