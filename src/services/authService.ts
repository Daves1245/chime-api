import bcrypt from 'brypt.js';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/primsa';
import { AuthPayload } from '@types/auth';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '11');

export const hashPassword = async (password: string): Promise<string> => {

}

export const verifyPassword = async (password: string, hash: string): Promise<Boolean> {

}

export const generateTokens = (userId: string, email: string, handle: string) => {

}

export const storeRefreshToken = async (userId: string, token: string) => {

}

export const revokeRefreshToken = async (token: string) => {

}
