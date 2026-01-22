import { JWTPayload } from './auth.types';

export interface ServerToClientEvents {
  // Tournament events
  tournamentUpdate: (data: TournamentUpdateData) => void;
  playerJoined: (data: PlayerJoinedData) => void;
  playerLeft: (data: PlayerLeftData) => void;
  tournamentStarting: (data: TournamentStartData) => void;
  
  // Round/Play events
  roundStarted: (data: RoundStartData) => void;
  playStarted: (data: PlayStartData) => void;
  timerTick: (data: TimerData) => void;
  playerVoted: (data: PlayerVotedData) => void;
  playEnded: (data: PlayEndData) => void;
  roundEnded: (data: RoundEndData) => void;
  
  // Elimination events
  playersEliminated: (data: EliminationData) => void;
  
  // Tournament end
  tournamentEnded: (data: TournamentEndData) => void;
  
  // Chat
  chatMessage: (data: ChatMessageData) => void;
  
  // Errors
  error: (message: string) => void;
}

export interface ClientToServerEvents {
  // Tournament actions
  joinTournament: (tournamentId: string, callback: (response: JoinResponse) => void) => void;
  leaveTournament: (tournamentId: string) => void;
  
  // Voting
  vote: (data: VoteData, callback: (response: VoteResponse) => void) => void;
  
  // Chat
  sendMessage: (data: SendMessageData) => void;
}

export interface SocketData {
  user: JWTPayload;
  tournamentId?: string;
}

// Event data types
export interface TournamentUpdateData {
  tournamentId: string;
  status: string;
  playerCount: number;
  players: PlayerInfo[];
}

export interface PlayerJoinedData {
  tournamentId: string;
  player: PlayerInfo;
  playerCount: number;
}

export interface PlayerLeftData {
  tournamentId: string;
  playerId: string;
  playerCount: number;
}

export interface TournamentStartData {
  tournamentId: string;
  message: string;
  countdown: number;
}

export interface RoundStartData {
  tournamentId: string;
  roundNumber: number;
  playersRemaining: number;
}

export interface PlayStartData {
  tournamentId: string;
  roundNumber: number;
  playNumber: number;
  duration: number;
}

export interface TimerData {
  tournamentId: string;
  timeRemaining: number;
}

export interface PlayerVotedData {
  tournamentId: string;
  playerId: string;
  hasVoted: boolean;
}

export interface PlayEndData {
  tournamentId: string;
  roundNumber: number;
  playNumber: number;
  results: {
    yesCount: number;
    noCount: number;
    minority: 'YES' | 'NO' | 'TIE';
    playerResults: Array<{
      playerId: string;
      username: string;
      vote: 'YES' | 'NO' | null;
      earnedPoint: boolean;
      totalPoints: number;
    }>;
  };
}

export interface RoundEndData {
  tournamentId: string;
  roundNumber: number;
  playersRemaining: number;
  standings: Array<{
    playerId: string;
    username: string;
    totalPoints: number;
    isEliminated: boolean;
  }>;
}

export interface EliminationData {
  tournamentId: string;
  roundNumber: number;
  eliminatedPlayers: Array<{
    playerId: string;
    username: string;
    totalPoints: number;
  }>;
  remainingPlayers: Array<{
    playerId: string;
    username: string;
    totalPoints: number;
  }>;
}

export interface TournamentEndData {
  tournamentId: string;
  winners: Array<{
    placement: number;
    playerId: string;
    username: string;
    totalPoints: number;
    prize: number;
  }>;
}

export interface ChatMessageData {
  tournamentId: string;
  userId: string;
  username: string;
  message: string;
  timestamp: Date;
}

export interface PlayerInfo {
  id: string;
  userId: string;
  username: string;
  totalPoints: number;
  isEliminated: boolean;
  hasVoted?: boolean;
}

export interface VoteData {
  tournamentId: string;
  vote: 'YES' | 'NO';
}

export interface SendMessageData {
  tournamentId: string;
  message: string;
}

export interface JoinResponse {
  success: boolean;
  message?: string;
  tournament?: any;
}

export interface VoteResponse {
  success: boolean;
  message?: string;
}