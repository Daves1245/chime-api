import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/prisma';
import { AuthPayload } from '../types/auth';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '11');

export const hashPassword = async (password: string): Promise<string> => {
    return '';
}

export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
    return false;
}

export const generateTokens = (userId: string, email: string, handle: string) => {
    return { accessToken: '', refreshToken: '' };
}

export const storeRefreshToken = async (userId: string, token: string) => {
    
}

export const revokeRefreshToken = async (token: string) => {
    
}
