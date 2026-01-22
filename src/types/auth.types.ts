export interface RegisterDTO {
  username: string;
  email: string;
  password: string;
  referralCode?: string;
  verificationToken?: string;
  isEmailVerified?: boolean;
  verificationTokenExpiry?: Date;
}

export interface LoginDTO {
  email: string;
  password: string;
}

export interface GuestLoginDTO {
  username: string;
}

export interface AuthResponse {
  user: {
    id: string;
    username: string;
    email?: string;
    isGuest: boolean;
    coins: number;
    referralCode: string;
    verificationToken?: string;
    isEmailVerified?: boolean;
    verificationTokenExpiry?: Date;
  };
  token: string;
}

export interface JWTPayload {
  userId: string;
  username: string;
  isGuest: boolean;
}