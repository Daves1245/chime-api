import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/prisma';
import { AuthPayload } from '../types/auth';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '11');

export const hashPassword = async (password: string): Promise<string> => {
    return await bcrypt.hash(password, BCRYPT_ROUNDS);
}

export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
    return await bcrypt.compare(password, hash);
}

export const generateTokens = (userId: string, email: string, handle: string) => {
    const jti = randomBytes(16).toString('hex');
    const payload = { userId, email, handle, jti };
    const accessSecret = process.env.JWT_ACCESS_SECRET || '';
    const refreshSecret = process.env.JWT_REFRESH_SECRET || '';

    const accessToken = jwt.sign(payload, accessSecret);
    const refreshToken = jwt.sign(payload, refreshSecret);

    return { accessToken, refreshToken };
}

export const storeRefreshToken = async (userId: string, token: string) => {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
        data: {
            token,
            userId,
            expiresAt
        }
    });
}

export const revokeRefreshToken = async (token: string) => {
    await prisma.refreshToken.delete({
        where: { token }
    });
}
