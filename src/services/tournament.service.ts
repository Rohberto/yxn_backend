import prisma from '../config/database';
import { CreateTournamentDTO, JoinTournamentDTO, TournamentResponse } from '../types/tournament.types';
import crypto from 'crypto';
import { gameService } from './game.service';

export class TournamentService {
  // Generate unique room code
  private generateRoomCode(): string {
    return crypto.randomBytes(3).toString('hex').toUpperCase(); // 6 char code
  }

  // Create tournament (user-created private room)
  async createTournament(userId: string, data: CreateTournamentDTO): Promise<TournamentResponse> {
    // Check if user has enough coins
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // For private rooms, creator doesn't pay entry fee to create
    // They pay when they join

    const roomCode = data.isPrivate ? this.generateRoomCode() : null;

    const tournament = await prisma.tournament.create({
      data: {
        name: data.name,
        entryFee: data.entryFee,
        prizePool: 0, // Will accumulate as players join
        maxPlayers: data.maxPlayers,
        minPlayers: data.minPlayers || 5,
        isPrivate: data.isPrivate,
        roomCode: roomCode,
        createdBy: userId,
        status: 'WAITING',
      },
      include: {
        players: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    });

    return this.formatTournamentResponse(tournament);
  }

  // Create public tournament (backend auto-creates these)
async createPublicTournament(entryFee: number, maxPlayers: number): Promise<TournamentResponse> {
  const tournament = await prisma.tournament.create({
    data: {
      name: `${entryFee} Coins Tournament`,
      entryFee,
      prizePool: 0,
      maxPlayers,
      minPlayers: 5,
      isPrivate: false,
      status: 'WAITING',
      waitingTime: 300,
     autoStartAt: new Date(Date.now() + 300 * 1000), // Auto-start after waitingTime seconds
    },
    include: {
      players: {
        include: {
          user: {
            select: {
              username: true,
            },
          },
        },
      },
    },
  });

  return this.formatTournamentResponse(tournament);
}

async checkAndStartTournament(tournamentId: string): Promise<boolean> {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      players: true,
    },
  });

  if (!tournament || tournament.status !== 'WAITING') {
    return false;
  }

  const now = new Date();

  // Check if auto-start time has passed
  if (tournament.autoStartAt && now >= tournament.autoStartAt) {
    const playerCount = tournament.players.length;

    // If less than min players, cancel tournament
    if (playerCount < tournament.minPlayers) {
      await this.cancelTournament(tournamentId);
      return false;
    }

    // Start tournament
    await this.startTournament(tournamentId);
    return true;
  }

  return false;
}
// Cancel tournament and refund all players
async cancelTournament(tournamentId: string): Promise<void> {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      players: {
        include: {
          user: true,
        },
      },
    },
  });

  if (!tournament) {
    throw new Error('Tournament not found');
  }

  console.log(`❌ Cancelling tournament ${tournament.name} - insufficient players`);

  // Refund all players
  const refundTransactions = tournament.players.map(player => [
    // Refund coins
    prisma.user.update({
      where: { id: player.userId },
      data: { coins: { increment: tournament.entryFee } },
    }),
    // Record transaction
    prisma.transaction.create({
      data: {
        userId: player.userId,
        type: 'ADMIN_CREDIT',
        amount: tournament.entryFee,
        description: `Refund - Tournament cancelled (${tournament.name})`,
        tournamentId: tournament.id,
      },
    }),
  ]).flat();

  await prisma.$transaction([
    ...refundTransactions,
    // Update tournament status
    prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        status: 'CANCELLED',
        endedAt: new Date(),
      },
    }),
  ]);
}

// Start tournament
async startTournament(tournamentId: string): Promise<void> {
  await gameService.startTournament(tournamentId);
}

  // Join tournament
  async joinTournament(userId: string, data: JoinTournamentDTO): Promise<TournamentResponse> {
    let tournament;

    // Find tournament by ID or room code
    if (data.tournamentId) {
      tournament = await prisma.tournament.findUnique({
        where: { id: data.tournamentId },
        include: {
          players: {
            include: {
              user: {
                select: {
                  username: true,
                },
              },
            },
          },
        },
      });
    } else if (data.roomCode) {
      tournament = await prisma.tournament.findUnique({
        where: { roomCode: data.roomCode },
        include: {
          players: {
            include: {
              user: {
                select: {
                  username: true,
                },
              },
            },
          },
        },
      });
    } else {
      throw new Error('Tournament ID or room code required');
    }

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    // Check if tournament is already full
    if (tournament.players.length >= tournament.maxPlayers) {
      throw new Error('Tournament is full');
    }

    // Check if tournament already started
    if (tournament.status !== 'WAITING') {
      throw new Error('Tournament already started');
    }

    // Check if user already joined
    const existingPlayer = tournament.players.find(p => p.userId === userId);
    if (existingPlayer) {
      throw new Error('Already joined this tournament');
    }

    // Check if user has enough coins
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    if (user.coins < tournament.entryFee) {
      throw new Error('Insufficient coins');
    }

    // Check email verification for paid tournaments
    if (tournament.entryFee > 0 && !user.isGuest && !user.isEmailVerified) {
      throw new Error('Email verification required for paid tournaments');
    }

    // Deduct entry fee and add to prize pool
    await prisma.$transaction([
      // Deduct coins from user
      prisma.user.update({
        where: { id: userId },
        data: { coins: { decrement: tournament.entryFee } },
      }),
      // Record transaction
      prisma.transaction.create({
        data: {
          userId: userId,
          type: 'ENTRY_FEE',
          amount: -tournament.entryFee,
          description: `Entry fee for ${tournament.name}`,
          tournamentId: tournament.id,
        },
      }),
      // Add player to tournament
      prisma.tournamentPlayer.create({
        data: {
          tournamentId: tournament.id,
          userId: userId,
        },
      }),
      // Update prize pool (90% goes to prize pool, 10% platform fee)
      prisma.tournament.update({
        where: { id: tournament.id },
        data: {
          prizePool: {
            increment: Math.floor(tournament.entryFee * 0.9),
          },
        },
      }),
    ]);

    // Fetch updated tournament
    const updatedTournament = await prisma.tournament.findUnique({
      where: { id: tournament.id },
      include: {
        players: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    });

    return this.formatTournamentResponse(updatedTournament!);
  }

  // Get all available public tournaments
  async getPublicTournaments(): Promise<TournamentResponse[]> {
    const tournaments = await prisma.tournament.findMany({
      where: {
        isPrivate: false,
        status: 'WAITING',
      },
      include: {
        players: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return tournaments.map(t => this.formatTournamentResponse(t));
  }

  // Get tournament by ID
  async getTournamentById(tournamentId: string): Promise<TournamentResponse> {
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        players: {
          include: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    return this.formatTournamentResponse(tournament);
  }

  // Get user's tournaments (history)
  async getUserTournaments(userId: string) {
    const tournaments = await prisma.tournamentPlayer.findMany({
      where: { userId },
      include: {
        tournament: {
          include: {
            players: {
              include: {
                user: {
                  select: {
                    username: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        joinedAt: 'desc',
      },
      take: 20, // Last 20 tournaments
    });

    return tournaments.map(tp => ({
      ...this.formatTournamentResponse(tp.tournament),
      myPlacement: tp.placement,
      myPrize: tp.prizeWon,
      myPoints: tp.totalPoints,
    }));
  }

  // Leave tournament (before it starts)
  async leaveTournament(userId: string, tournamentId: string): Promise<{ message: string }> {
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
    });

    if (!tournament) {
      throw new Error('Tournament not found');
    }

    if (tournament.status !== 'WAITING') {
      throw new Error('Cannot leave tournament after it has started');
    }

    const player = await prisma.tournamentPlayer.findFirst({
      where: {
        tournamentId,
        userId,
      },
    });

    if (!player) {
      throw new Error('Not in this tournament');
    }

    // Refund entry fee
    await prisma.$transaction([
      // Remove player
      prisma.tournamentPlayer.delete({
        where: { id: player.id },
      }),
      // Refund coins
      prisma.user.update({
        where: { id: userId },
        data: { coins: { increment: tournament.entryFee } },
      }),
      // Record transaction
      prisma.transaction.create({
        data: {
          userId: userId,
          type: 'ADMIN_CREDIT',
          amount: tournament.entryFee,
          description: `Refund for leaving ${tournament.name}`,
          tournamentId: tournament.id,
        },
      }),
      // Update prize pool
      prisma.tournament.update({
        where: { id: tournamentId },
        data: {
          prizePool: {
            decrement: Math.floor(tournament.entryFee * 0.9),
          },
        },
      }),
    ]);

    return { message: 'Left tournament successfully' };
  }

  // Helper to format response
  private formatTournamentResponse(tournament: any): TournamentResponse {
    return {
      id: tournament.id,
      name: tournament.name,
      entryFee: tournament.entryFee,
      prizePool: tournament.prizePool,
      maxPlayers: tournament.maxPlayers,
      minPlayers: tournament.minPlayers,
      currentPlayers: tournament.players?.length || 0,
      status: tournament.status,
      isPrivate: tournament.isPrivate,
      roomCode: tournament.roomCode,
      createdBy: tournament.createdBy,
      players: tournament.players?.map((p: any) => ({
        id: p.id,
        username: p.user.username,
        totalPoints: p.totalPoints,
      })) || [],
    };
  }
}