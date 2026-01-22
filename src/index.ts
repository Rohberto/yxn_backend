import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import http from 'http';
import { config } from './config/env';
import prisma from './config/database';
import authRoutes from './routes/auth.routes';
import { initializeSocket } from './sockets';
import tournamentRoutes from './routes/tournament.routes';
import { scheduler } from './services/scheduler.service';
import { gameService } from './services/game.service';

const app: Express = express();
const httpServer = http.createServer(app);


// Initialize Socket.io
const socketManager = initializeSocket(httpServer);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

//routes
app.use('/api/auth', authRoutes);
app.use('/api/tournament', tournamentRoutes);

// Health check route
app.get('/health', (req: Request, res: Response) => {
  res.json({ 
    status: 'ok', 
    message: 'YXN Backend is running!',
    timestamp: new Date().toISOString()
  });
});

// API routes will go here
app.get('/api', (req: Request, res: Response) => {
  res.json({ 
    message: 'YXN API v1',
    endpoints: {
      health: '/health',
      api: '/api'
    }
  });
});

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err: Error, req: Request, res: Response, next: any) => {
  console.error(err.stack);
  res.status(500).json({ 
    error: 'Something went wrong!',
    message: config.nodeEnv === 'development' ? err.message : undefined
  });
});

// Start server
const PORT = config.port;

httpServer.listen(PORT, () => {
  console.log(`🚀 YXN Backend running on port ${PORT}`);
  console.log(`📊 Environment: ${config.nodeEnv}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/health`);

  scheduler.start();
});

// Graceful shutdown
process.on('SIGTERM', async () => {
   console.log('SIGTERM received, shutting down gracefully...');
  scheduler.stop();
  gameService.cleanup();
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
 console.log('SIGINT received, shutting down gracefully...');
  scheduler.stop();
  gameService.cleanup();
  await prisma.$disconnect();
  process.exit(0);
});