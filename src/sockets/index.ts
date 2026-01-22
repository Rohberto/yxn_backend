import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import { verifyToken } from '../utils/jwt';
import {
  ServerToClientEvents,
  ClientToServerEvents,
  SocketData,
} from '../types/socket.types';
import { gameService } from '../services/game.service';
import prisma from '../config/database';

type SocketServer = Server<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;
type SocketClient = Socket<ClientToServerEvents, ServerToClientEvents, {}, SocketData>;

export class SocketManager {
  private io: SocketServer;

  constructor(httpServer: HTTPServer) {
    this.io = new Server(httpServer, {
      cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:3000',
        credentials: true,
      },
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  private setupMiddleware() {
    // Authentication middleware
    this.io.use((socket: SocketClient, next) => {
      try {
        const token = socket.handshake.auth.token;

        if (!token) {
          return next(new Error('Authentication token required'));
        }

        const decoded = verifyToken(token);
        socket.data.user = decoded;
        next();
      } catch (error) {
        next(new Error('Invalid token'));
      }
    });
  }

  private setupEventHandlers() {
    this.io.on('connection', (socket: SocketClient) => {
      console.log(`✅ User connected: ${socket.data.user?.username} (${socket.id})`);

      // Join tournament
      socket.on('joinTournament', async (tournamentId, callback) => {
        try {
          // Join socket room
          socket.join(tournamentId);
          socket.data.tournamentId = tournamentId;

          console.log(`🎮 ${socket.data.user.username} joined tournament ${tournamentId}`);

          // We'll implement actual tournament logic in the game service
          callback({ success: true, message: 'Joined tournament successfully' });
        } catch (error: any) {
          callback({ success: false, message: error.message });
        }
      });

      // Leave tournament
      socket.on('leaveTournament', (tournamentId) => {
        socket.leave(tournamentId);
        socket.data.tournamentId = undefined;
        console.log(`👋 ${socket.data.user.username} left tournament ${tournamentId}`);
      });

      // Vote
      socket.on('vote', async (data, callback) => {
  try {
    if (!socket.data.tournamentId) {
      callback({ success: false, message: 'Not in a tournament' });
      return;
    }

    // Find player ID
    const player = await prisma.tournamentPlayer.findFirst({
      where: {
        tournamentId: data.tournamentId,
        userId: socket.data.user.userId,
      },
    });

    if (!player) {
      callback({ success: false, message: 'Not a player in this tournament' });
      return;
    }

    await gameService.submitVote(data.tournamentId, player.id, data.vote);
    callback({ success: true });
  } catch (error: any) {
    callback({ success: false, message: error.message });
  }
});

      // Disconnect
      socket.on('disconnect', () => {
        console.log(`❌ User disconnected: ${socket.data.user?.username}`);
      });
    });
  }

  // Helper methods to emit events
  public emitToTournament(tournamentId: string, event: keyof ServerToClientEvents, data: any) {
    this.io.to(tournamentId).emit(event as any, data);
  }

  public emitToUser(socketId: string, event: keyof ServerToClientEvents, data: any) {
    this.io.to(socketId).emit(event as any, data);
  }

  public getIO(): SocketServer {
    return this.io;
  }
}

export let socketManager: SocketManager;

export const initializeSocket = (httpServer: HTTPServer): SocketManager => {
  socketManager = new SocketManager(httpServer);
  return socketManager;
};