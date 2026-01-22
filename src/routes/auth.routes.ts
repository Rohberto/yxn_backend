import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();
const authController = new AuthController();

// Public routes
router.post('/guest', (req, res) => authController.guestLogin(req, res));
router.post('/register', (req, res) => authController.register(req, res));
router.post('/login', (req, res) => authController.login(req, res));
// Add these routes
router.get('/verify-email', (req, res) => authController.verifyEmail(req, res));
router.post('/resend-verification', (req, res) => authController.resendVerification(req, res));
// Protected routes
router.get('/profile', authenticate, (req, res) => authController.getProfile(req, res));

export default router;

/*eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiI5ZGYwYTI3YS1jMzY1LTQ5NDItYTUzYS1iYzUwNDM4MzhiYmUiLCJ1c2VybmFtZSI6IlJvYmVydCIsImlzR3Vlc3QiOnRydWUsImlhdCI6MTc2OTAxNDUxOSwiZXhwIjoxNzcxNjA2NTE5fQ.scXSqFgZZBV9duzP_WwLplMUIXE9-wYgid7XoOYvx1E */