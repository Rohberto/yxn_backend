export interface GameState {
  tournamentId: string;
  currentRound: number;
  currentPlay: number;
  status: 'WAITING' | 'VOTING' | 'PROCESSING' | 'ROUND_END' | 'TOURNAMENT_END';
  timeRemaining: number;
  players: PlayerGameState[];
}

export interface PlayerGameState {
  playerId: string;
  userId: string;
  username: string;
  totalPoints: number;
  isEliminated: boolean;
  hasVoted: boolean;
  currentVote?: 'YES' | 'NO' | null;
}

export interface VoteResult {
  yesCount: number;
  noCount: number;
  minority: 'YES' | 'NO' | 'TIE';
  yesVoters: string[];
  noVoters: string[];
  nullVoters: string[];
}

export interface PlayResult {
  playNumber: number;
  voteResult: VoteResult;
  pointsAwarded: Array<{
    playerId: string;
    username: string;
    vote: 'YES' | 'NO' | null;
    earnedPoint: boolean;
    totalPoints: number;
  }>;
}

export interface RoundResult {
  roundNumber: number;
  plays: PlayResult[];
  standings: Array<{
    playerId: string;
    username: string;
    totalPoints: number;
    isEliminated: boolean;
  }>;
  eliminatedPlayers: Array<{
    playerId: string;
    username: string;
    totalPoints: number;
  }>;
}