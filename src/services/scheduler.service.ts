import { TournamentService } from './tournament.service';
import prisma from '../config/database';

const tournamentService = new TournamentService();

export class SchedulerService {
  private checkInterval: NodeJS.Timeout | null = null;
  private publicTournamentTrackers: Map<number, string> = new Map(); // entryFee -> tournamentId

  // Start the scheduler
  start() {
    console.log('🕐 Tournament scheduler started');

    // Create initial public tournaments
    this.ensurePublicTournamentsExist();

    // Check tournaments every 10 seconds
    this.checkInterval = setInterval(() => {
      this.checkTournaments();
      this.ensurePublicTournamentsExist();
      console.log('🕐 Scheduler check executed');
    }, 10000); // 10 seconds
  }

  // Stop the scheduler
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log('🛑 Tournament scheduler stopped');
    }
  }

  // Ensure each entry fee tier has a public tournament
  private async ensurePublicTournamentsExist() {
    const TOURNAMENT_TIERS = [
      { entryFee: 5, maxPlayers: 20 },
      { entryFee: 10, maxPlayers: 20 },
      { entryFee: 50, maxPlayers: 20 },
      { entryFee: 100, maxPlayers: 50 },
    ];

    for (const tier of TOURNAMENT_TIERS) {
      try {
        // Check if there's an active tournament for this tier
        const existingTournament = await prisma.tournament.findFirst({
          where: {
            entryFee: tier.entryFee,
            isPrivate: false,
            status: {
              in: ['WAITING', 'IN_PROGRESS'],
            },
          },
        });

        // If no active tournament exists, create one
        if (!existingTournament) {
          const newTournament = await tournamentService.createPublicTournament(
            tier.entryFee,
            tier.maxPlayers
          );
          this.publicTournamentTrackers.set(tier.entryFee, newTournament.id);
          console.log(`✅ Created new public tournament: ${tier.entryFee} coins (ID: ${newTournament.id})`);
        } else {
          this.publicTournamentTrackers.set(tier.entryFee, existingTournament.id);
        }
      } catch (error) {
        console.error(`❌ Error ensuring tournament for ${tier.entryFee} coins:`, error);
      }
    }
  }

  // Check all waiting tournaments for auto-start or cancellation
  private async checkTournaments() {
    try {
      const waitingTournaments = await prisma.tournament.findMany({
        where: {
          status: 'WAITING',
          autoStartAt: {
            not: null,
          },
        },
        include: {
          players: true,
        },
      });

      const now = new Date();

      for (const tournament of waitingTournaments) {
        if (!tournament.autoStartAt) continue;

        // Check if auto-start time has passed
        if (now >= tournament.autoStartAt) {
          const playerCount = tournament.players.length;

          if (playerCount < tournament.minPlayers) {
            // Cancel tournament
            console.log(`⏰ Auto-cancelling tournament ${tournament.id} - only ${playerCount}/${tournament.minPlayers} players`);
            await tournamentService.cancelTournament(tournament.id);

            // If it's a public tournament, it will be recreated by ensurePublicTournamentsExist
          } else {
            // Start tournament
            console.log(`⏰ Auto-starting tournament ${tournament.id} with ${playerCount} players`);
            await tournamentService.startTournament(tournament.id);
            
            // Emit socket event (we'll implement this later)
            // socketManager.emitToTournament(tournament.id, 'tournamentStarting', { ... });
          }
        }
      }
    } catch (error) {
      console.error('❌ Error checking tournaments:', error);
    }
  }
}

export const scheduler = new SchedulerService();