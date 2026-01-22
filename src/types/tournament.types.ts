export interface CreateTournamentDTO {
  name: string;
  entryFee: number;
  maxPlayers: number;
  minPlayers?: number;
  isPrivate: boolean;
}

export interface JoinTournamentDTO {
  tournamentId?: string;
  roomCode?: string;
}

export interface TournamentResponse {
  id: string;
  name: string;
  entryFee: number;
  prizePool: number;
  maxPlayers: number;
  minPlayers: number;
  currentPlayers: number;
  status: string;
  isPrivate: boolean;
  roomCode?: string;
  createdBy?: string;
  waitingTime?: number;
  players: Array<{
    id: string;
    username: string;
    totalPoints: number;
  }>;
}