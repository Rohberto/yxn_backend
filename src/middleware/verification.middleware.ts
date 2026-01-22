import { Request, Response, NextFunction } from 'express';
import prisma from '../config/database';

export const requireVerifiedEmail = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { isEmailVerified: true, isGuest: true },
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Guests can play free tournaments
    if (user.isGuest) {
      next();
      return;
    }

    // Full accounts need verified email for paid features
    if (!user.isEmailVerified) {
      res.status(403).json({ 
        error: 'Email verification required',
        message: 'Please verify your email to access paid tournaments'
      });
      return;
    }

    next();
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
};