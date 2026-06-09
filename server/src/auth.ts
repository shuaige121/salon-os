import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';

export type Role = 'boss' | 'finance' | 'manager' | 'staff';
export interface Claims {
  sub: string;
  role: Role;
  name: string;
}

const SECRET = process.env.JWT_SECRET || '';

export function signToken(c: Claims): string {
  if (!SECRET) throw new Error('JWT_SECRET not set');
  return jwt.sign(c, SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): Claims | null {
  if (!SECRET || !token) return null;
  try {
    return jwt.verify(token, SECRET) as Claims;
  } catch {
    return null;
  }
}

/** scrypt password hash → "salt:derivedKey" (hex). No external dep needed. */
export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  const dk = scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${dk}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, dk] = stored.split(':');
  if (!salt || !dk) return false;
  const want = Buffer.from(dk, 'hex');
  const calc = scryptSync(pw, salt, 64);
  return calc.length === want.length && timingSafeEqual(calc, want);
}
