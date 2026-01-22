import prisma from '../config/database';
import { socketManager } from '../sockets';
import { GameState, VoteResult, PlayResult, RoundResult } from '../types/game.types';

export class GameService {
  private gameTimers: Map<string, NodeJS.Timeout> = new Map();
  private gameStates: Map<string, GameState> = new Map();

  // Start tournament
  async startTournament(tournamentId: string): Promise<void> {
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        players: {
          where: { isEliminated: false },
          include: {
            user: {
              select: {
                id: true,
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

    if (tournament.status !== 'WAITING') {
      throw new Error('Tournament already started or ended');
    }

    if (tournament.players.length < tournament.minPlayers) {
      throw new Error('Not enough players to start');
    }

    // Update tournament status
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
      },
    });

    console.log(`🎮 Starting tournament ${tournamentId} with ${tournament.players.length} players`);

    // Notify all players
    socketManager.emitToTournament(tournamentId, 'tournamentStarting', {
      tournamentId,
      message: 'Tournament starting!',
      countdown: 3,
    });

    // Wait 3 seconds then start first round
    setTimeout(() => {
      this.startRound(tournamentId, 1);
    }, 3000);
  }

  // Start a round (Round = 3 plays)
  async startRound(tournamentId: string, roundNumber: number): Promise<void> {
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        players: {
          where: { isEliminated: false },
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

    if (!tournament) return;

    console.log(`🔄 Round ${roundNumber} starting - ${tournament.players.length} players remaining`);

    // Update tournament
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: { currentRound: roundNumber },
    });

    // Notify players
    socketManager.emitToTournament(tournamentId, 'roundStarted', {
      tournamentId,
      roundNumber,
      playersRemaining: tournament.players.length,
    });

    // Wait 2 seconds then start first play
    setTimeout(() => {
      this.startPlay(tournamentId, roundNumber, 1);
    }, 2000);
  }

  // Start a single play (10 seconds voting)
  async startPlay(tournamentId: string, roundNumber: number, playNumber: number): Promise<void> {
    console.log(`▶️  Play ${playNumber}/3 of Round ${roundNumber}`);

    // Create round record
    const round = await prisma.round.create({
      data: {
        tournamentId,
        roundNumber,
        playNumber,
        status: 'VOTING',
      },
    });

    // Initialize game state
    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
      include: {
        players: {
          where: { isEliminated: false },
          include: {
            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        },
      },
    });

    if (!tournament) return;

    const gameState: GameState = {
      tournamentId,
      currentRound: roundNumber,
      currentPlay: playNumber,
      status: 'VOTING',
      timeRemaining: 10,
      players: tournament.players.map(p => ({
        playerId: p.id,
        userId: p.user.id,
        username: p.user.username,
        totalPoints: p.totalPoints,
        isEliminated: false,
        hasVoted: false,
      })),
    };

    this.gameStates.set(tournamentId, gameState);

    // Notify players voting started
    socketManager.emitToTournament(tournamentId, 'playStarted', {
      tournamentId,
      roundNumber,
      playNumber,
      duration: 10,
    });

    // Start countdown timer
    this.startVotingTimer(tournamentId, round.id, 10);
  }

  // Countdown timer
  private startVotingTimer(tournamentId: string, roundId: string, duration: number): void {
    let timeRemaining = duration;

    const timer = setInterval(() => {
      timeRemaining--;

      // Update game state
      const gameState = this.gameStates.get(tournamentId);
      if (gameState) {
        gameState.timeRemaining = timeRemaining;
      }

      // Emit timer tick
      socketManager.emitToTournament(tournamentId, 'timerTick', {
        tournamentId,
        timeRemaining,
      });

      // Time's up!
      if (timeRemaining <= 0) {
        clearInterval(timer);
        this.gameTimers.delete(tournamentId);
        this.endPlay(tournamentId, roundId);
      }
    }, 1000);

    this.gameTimers.set(tournamentId, timer);
  }

  // Player votes
  async submitVote(tournamentId: string, playerId: string, vote: 'YES' | 'NO'): Promise<void> {
    const gameState = this.gameStates.get(tournamentId);
    if (!gameState || gameState.status !== 'VOTING') {
      throw new Error('Not in voting phase');
    }

    // Find active round
    const round = await prisma.round.findFirst({
      where: {
        tournamentId,
        roundNumber: gameState.currentRound,
        playNumber: gameState.currentPlay,
        status: 'VOTING',
      },
    });

    if (!round) {
      throw new Error('No active voting round');
    }

    // Check if already voted
    const existingVote = await prisma.vote.findFirst({
      where: {
        roundId: round.id,
        playerId,
      },
    });

    if (existingVote) {
      throw new Error('Already voted');
    }

    // Get player info
    const player = await prisma.tournamentPlayer.findUnique({
      where: { id: playerId },
      include: {
        user: true,
      },
    });

    if (!player) {
      throw new Error('Player not found');
    }

    // Record vote
    await prisma.vote.create({
      data: {
        roundId: round.id,
        playerId,
        userId: player.userId,
        vote,
        votedAt: new Date(),
      },
    });

    // Update game state
    const playerState = gameState.players.find(p => p.playerId === playerId);
    if (playerState) {
      playerState.hasVoted = true;
      playerState.currentVote = vote;
    }

    // Notify tournament that player voted
    socketManager.emitToTournament(tournamentId, 'playerVoted', {
      tournamentId,
      playerId,
      hasVoted: true,
    });

    console.log(`✅ ${player.user.username} voted ${vote}`);
  }

  // End play and calculate results
  private async endPlay(tournamentId: string, roundId: string): Promise<void> {
    console.log(`⏱️  Time's up! Processing votes...`);

    const gameState = this.gameStates.get(tournamentId);
    if (!gameState) return;

    gameState.status = 'PROCESSING';

    // Get all votes
    const votes = await prisma.vote.findMany({
      where: { roundId },
      include: {
        player: {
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

    // Calculate results
    const yesVotes = votes.filter(v => v.vote === 'YES');
    const noVotes = votes.filter(v => v.vote === 'NO');
    const nullVotes = votes.filter(v => v.vote === null);

    const yesCount = yesVotes.length;
    const noCount = noVotes.length;

    let minority: 'YES' | 'NO' | 'TIE';
    let minorityVoters: typeof votes = [];

    if (yesCount < noCount) {
      minority = 'YES';
      minorityVoters = yesVotes;
    } else if (noCount < yesCount) {
      minority = 'NO';
      minorityVoters = noVotes;
    } else {
      minority = 'TIE';
      minorityVoters = []; // No one gets points on tie
    }

    console.log(`📊 Results: YES=${yesCount}, NO=${noCount}, NULL=${nullVotes.length}, MINORITY=${minority}`);

    // Award points to minority voters
    const pointsAwarded = [];

    for (const vote of votes) {
      const earnedPoint = minorityVoters.some(mv => mv.id === vote.id);

      if (earnedPoint) {
        await prisma.$transaction([
          // Update vote points
          prisma.vote.update({
            where: { id: vote.id },
            data: { points: 1 },
          }),
          // Update player total points
          prisma.tournamentPlayer.update({
            where: { id: vote.playerId },
            data: { totalPoints: { increment: 1 } },
          }),
        ]);
      }

      // Get updated player
      const updatedPlayer = await prisma.tournamentPlayer.findUnique({
        where: { id: vote.playerId },
      });

      pointsAwarded.push({
        playerId: vote.playerId,
        username: vote.player.user.username,
        vote: vote.vote,
        earnedPoint,
        totalPoints: updatedPlayer?.totalPoints || 0,
      });
    }

    // Update round
    await prisma.round.update({
      where: { id: roundId },
      data: {
        status: 'COMPLETED',
        endedAt: new Date(),
        yesCount,
        noCount,
      },
    });

    // Emit results
    socketManager.emitToTournament(tournamentId, 'playEnded', {
      tournamentId,
      roundNumber: gameState.currentRound,
      playNumber: gameState.currentPlay,
      results: {
        yesCount,
        noCount,
        minority,
        playerResults: pointsAwarded,
      },
    });

    // Check if round is complete (3 plays done)
    const playsCompleted = await prisma.round.count({
      where: {
        tournamentId,
        roundNumber: gameState.currentRound,
        status: 'COMPLETED',
      },
    });

    if (playsCompleted >= 3) {
      // Round complete
      setTimeout(() => {
        this.endRound(tournamentId, gameState.currentRound);
      }, 3000); // 3 second delay to show results
    } else {
      // Next play
      setTimeout(() => {
        this.startPlay(tournamentId, gameState.currentRound, gameState.currentPlay + 1);
      }, 5000); // 5 second delay between plays
    }
  }

  // End round and eliminate players
  private async endRound(tournamentId: string, roundNumber: number): Promise<void> {
    console.log(`🏁 Round ${roundNumber} complete! Calculating eliminations...`);

    const players = await prisma.tournamentPlayer.findMany({
      where: {
        tournamentId,
        isEliminated: false,
      },
      include: {
        user: {
          select: {
            username: true,
          },
        },
      },
      orderBy: {
        totalPoints: 'desc',
      },
    });

    // Ensure odd number of players for next round
    const currentCount = players.length;
    let targetCount = currentCount;

    // Find the next odd number down
    if (currentCount % 2 === 0) {
      targetCount = currentCount - 1;
    }

    // If only 1 player left, tournament is over
    if (targetCount <= 1) {
      this.endTournament(tournamentId);
      return;
    }

    // Eliminate players with lowest points
    const playersToEliminate = currentCount - targetCount;
    const eliminatedPlayers = players.slice(-playersToEliminate);
    const remainingPlayers = players.slice(0, targetCount);

    // Mark as eliminated
    for (const player of eliminatedPlayers) {
      await prisma.tournamentPlayer.update({
        where: { id: player.id },
        data: { isEliminated: true },
      });
    }

    console.log(`❌ Eliminated ${eliminatedPlayers.length} players`);
    console.log(`✅ ${remainingPlayers.length} players advancing`);

    // Emit round results
    socketManager.emitToTournament(tournamentId, 'roundEnded', {
      tournamentId,
      roundNumber,
      playersRemaining: remainingPlayers.length,
      standings: players.map(p => ({
        playerId: p.id,
        username: p.user.username,
        totalPoints: p.totalPoints,
        isEliminated: eliminatedPlayers.some(ep => ep.id === p.id),
      })),
    });

    socketManager.emitToTournament(tournamentId, 'playersEliminated', {
      tournamentId,
      roundNumber,
      eliminatedPlayers: eliminatedPlayers.map(p => ({
        playerId: p.id,
        username: p.user.username,
        totalPoints: p.totalPoints,
      })),
      remainingPlayers: remainingPlayers.map(p => ({
        playerId: p.id,
        username: p.user.username,
        totalPoints: p.totalPoints,
      })),
    });

    // Start next round after delay
    setTimeout(() => {
      this.startRound(tournamentId, roundNumber + 1);
    }, 7000); // 7 seconds to review results
  }

  // End tournament and distribute prizes
  private async endTournament(tournamentId: string): Promise<void> {
    console.log(`🏆 Tournament ${tournamentId} complete!`);

    const players = await prisma.tournamentPlayer.findMany({
      where: { tournamentId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
      orderBy: {
        totalPoints: 'desc',
      },
    });

    const tournament = await prisma.tournament.findUnique({
      where: { id: tournamentId },
    });

    if (!tournament) return;

    // Top 3 winners
    const winners = players.slice(0, 3);

    // Prize distribution: 60%, 25%, 15%
    const prizeDistribution = [0.6, 0.25, 0.15];
    const prizes = prizeDistribution.map(pct => Math.floor(tournament.prizePool * pct));

    // Award prizes
    for (let i = 0; i < Math.min(winners.length, 3); i++) {
      const winner = winners[i];
      const prize = prizes[i];
      const placement = i + 1;

      await prisma.$transaction([
        // Update player record
        prisma.tournamentPlayer.update({
          where: { id: winner.id },
          data: {
            placement,
            prizeWon: prize,
          },
        }),
        // Award coins
        prisma.user.update({
          where: { id: winner.userId },
          data: { coins: { increment: prize } },
        }),
        // Record transaction
        prisma.transaction.create({
          data: {
            userId: winner.userId,
            type: 'PRIZE_WON',
            amount: prize,
            description: `${placement === 1 ? '1st' : placement === 2 ? '2nd' : '3rd'} place in ${tournament.name}`,
            tournamentId,
          },
        }),
        // Record winner
        prisma.winner.create({
          data: {
            tournamentId,
            userId: winner.userId,
            placement,
            prize,
          },
        }),
      ]);

      console.log(`🥇 ${placement}. ${winner.user.username} wins ${prize} coins!`);
    }

    // Update tournament status
    await prisma.tournament.update({
      where: { id: tournamentId },
      data: {
        status: 'COMPLETED',
        endedAt: new Date(),
      },
    });

    // Emit final results
    socketManager.emitToTournament(tournamentId, 'tournamentEnded', {
      tournamentId,
      winners: winners.slice(0, 3).map((w, i) => ({
        placement: i + 1,
        playerId: w.id,
        username: w.user.username,
        totalPoints: w.totalPoints,
        prize: prizes[i],
      })),
    });

    // Clean up
    this.gameStates.delete(tournamentId);
  }

  // Clean up on server shutdown
  cleanup(): void {
    for (const timer of this.gameTimers.values()) {
      clearInterval(timer);
    }
    this.gameTimers.clear();
    this.gameStates.clear();
  }
}

export const gameService = new GameService();