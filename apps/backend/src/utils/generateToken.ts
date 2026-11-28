import { Response } from 'express';
import * as jwt from 'jsonwebtoken';
import { createHash } from 'crypto';

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
  tokenType: 'access' | 'refresh';
}

function getJwtSecret(isRefresh: boolean): string {
  const secret = isRefresh
    ? (process.env.JWT_REFRESH_SECRET ?? process.env.JWT_SECRET)
    : process.env.JWT_SECRET;

  if (secret && secret.trim().length >= 16) {
    return secret;
  }

  if (process.env.NODE_ENV === 'test') {
    return isRefresh
      ? 'gebeya-test-refresh-secret-key-min-32-chars'
      : 'gebeya-test-access-secret-key-min-32-chars';
  }

  throw new Error(
    'JWT_SECRET environment variable must be set (minimum 16 characters).',
  );
}

export const generateJWTToken = (
  userId: string,
  email: string,
  role: string,
  isRefresh: boolean,
): string => {
  const secretKey = getJwtSecret(isRefresh);
  const expiresIn = isRefresh ? '15d' : '1h';
  return jwt.sign(
    {
      userId,
      email,
      role,
      tokenType: isRefresh ? 'refresh' : 'access',
    },
    secretKey,
    { expiresIn },
  );
};

export const storeTokenInCookie = (
  res: Response,
  token: string,
  isRefresh: boolean,
): void => {
  const tokenName = isRefresh ? 'refreshToken' : 'accessToken';
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(tokenName, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: isRefresh ? 15 * 24 * 60 * 60 * 1000 : 60 * 60 * 1000,
  });
};

export const clearAuthCookies = (res: Response): void => {
  const isProd = process.env.NODE_ENV === 'production';
  const opts = {
    httpOnly: true,
    secure: isProd,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
  };
  res.clearCookie('accessToken', opts);
  res.clearCookie('refreshToken', opts);
};

export const verifyToken = (token: string, isRefresh = false): JwtPayload => {
  const secretKey = getJwtSecret(isRefresh);
  const decoded = jwt.verify(token, secretKey) as JwtPayload;
  if (!decoded?.userId) {
    throw new Error('Invalid token');
  }
  return decoded;
};

export const hashToken = (token: string): string => {
  return createHash('sha256').update(token).digest('hex');
};
