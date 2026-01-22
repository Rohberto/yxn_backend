import prisma from '../config/database';
import { hashPassword, comparePassword } from '../utils/password';
import { generateToken } from '../utils/jwt';
import {
  RegisterDTO,
  LoginDTO,
  GuestLoginDTO,
  AuthResponse,
} from '../types/auth.types';
import crypto from 'crypto';
import  emailService  from './email.service';

export class AuthService {
  // Guest Login
  async guestLogin(data: GuestLoginDTO): Promise<AuthResponse> {
    // Check if username exists
    const existingUser = await prisma.user.findUnique({
      where: { username: data.username },
    });

    if (existingUser) {
      throw new Error('Username already taken');
    }

    // Create guest user with 50 free coins
    const user = await prisma.user.create({
      data: {
        username: data.username,
        isGuest: true,
        coins: 50, // Welcome bonus
      },
    });

    // Generate token
    const token = generateToken({
      userId: user.id,
      username: user.username,
      isGuest: true,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        isGuest: user.isGuest,
        coins: user.coins,
        referralCode: user.referralCode,
      },
      token,
    };
  }

  // Register full account
   async register(data: RegisterDTO): Promise<AuthResponse> {
    // Check if email or username exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: data.email }, { username: data.username }],
      },
    });

    if (existingUser) {
      throw new Error('Email or username already exists');
    }

    // Hash password
    const hashedPassword = await hashPassword(data.password);

    // Generate verification token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    // Handle referral
    let referrer = null;
    if (data.referralCode) {
      referrer = await prisma.user.findUnique({
        where: { referralCode: data.referralCode },
      });
    }

    // Create user with 100 free coins
    const user = await prisma.user.create({
      data: {
        username: data.username,
        email: data.email,
        password: hashedPassword,
        isGuest: false,
        coins: 100,
        referredBy: referrer?.id,
        verificationToken,
        verificationTokenExpiry,
        isEmailVerified: false,
      },
    });

    // Send verification email (async, don't block registration)
    emailService.sendVerificationEmail(user.email!, user.username, verificationToken)
      .catch(err => console.error('Failed to send verification email:', err));

    // Give referrer bonus if exists
    if (referrer) {
      await prisma.user.update({
        where: { id: referrer.id },
        data: { coins: { increment: 50 } },
      });

      await prisma.transaction.create({
        data: {
          userId: referrer.id,
          type: 'REFERRAL_BONUS',
          amount: 50,
          description: `Referral bonus from ${user.username}`,
        },
      });
    }

    // Generate token
    const token = generateToken({
      userId: user.id,
      username: user.username,
      isGuest: false,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email!,
        isGuest: user.isGuest,
        coins: user.coins,
        referralCode: user.referralCode,
        isEmailVerified: user.isEmailVerified,
      },
      token,
    };
  }

  // Verify email
  async verifyEmail(token: string): Promise<{ message: string }> {
    const user = await prisma.user.findFirst({
      where: {
        verificationToken: token,
        verificationTokenExpiry: {
          gt: new Date(), // Token not expired
        },
      },
    });

    if (!user) {
      throw new Error('Invalid or expired verification token');
    }

    // Update user
    await prisma.user.update({
      where: { id: user.id },
      data: {
        isEmailVerified: true,
        verificationToken: null,
        verificationTokenExpiry: null,
      },
    });

    return { message: 'Email verified successfully!' };
  }

  // Resend verification email
  async resendVerificationEmail(email: string): Promise<{ message: string }> {
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new Error('User not found');
    }

    if (user.isEmailVerified) {
      throw new Error('Email already verified');
    }

    // Generate new token
    const verificationToken = crypto.randomBytes(32).toString('hex');
    const verificationTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        verificationToken,
        verificationTokenExpiry,
      },
    });

    // Send email
    await emailService.sendVerificationEmail(user.email!, user.username, verificationToken);

    return { message: 'Verification email sent!' };
  }

  // Login
  async login(data: LoginDTO): Promise<AuthResponse> {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: data.email },
    });

    if (!user || !user.password) {
      throw new Error('Invalid credentials');
    }

    // Verify password
    const isValidPassword = await comparePassword(data.password, user.password);

    if (!isValidPassword) {
      throw new Error('Invalid credentials');
    }

    // Generate token
    const token = generateToken({
      userId: user.id,
      username: user.username,
      isGuest: user.isGuest,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email!,
        isGuest: user.isGuest,
        coins: user.coins,
        referralCode: user.referralCode,
        isEmailVerified: user.isEmailVerified,
      },
      token,
    };
  }

  // Get user profile
  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        isGuest: true,
        coins: true,
        referralCode: true,
        isEmailVerified: true,
        createdAt: true,
        _count: {
          select: {
            referrals: true,
            tournaments: true,
          },
        },
      },
    });

    if (!user) {
      throw new Error('User not found');
    }

    return user;
  }
}