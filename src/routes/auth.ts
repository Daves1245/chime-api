import { Router, Request, Response } from 'express';
import { PrismaClient } from '../generated/prisma';
import { validateRegistration, validateLogin } from '../middleware/validation';
import { authenticateToken } from '../middleware/auth';
import * as authService from '../services/authService';
import { RegisterDTO, LoginDTO, AuthRequest } from '../types/auth';
import jwt from 'jsonwebtoken';

const router = Router();
const prisma = new PrismaClient();

router.post('/register', validateRegistration, async (req: Request, res: Response): Promise<void> => {
    try {
        const { email, password, handle, displayName }: RegisterDTO = req.body;

        // check if user already exists
        const existing = await prisma.user.findFirst({
            where: { OR: [{ email }, { handle }]}
        });

        if (existing) {
            res.status(409).json({
                error: existing.email == email ? 'A user with that email already exists' : 'A user with that handle already exists'
            });
            return;
        }

        const passwordHash = await authService.hashPassword(password);

        // TODO ensure this is atomic and the entire process works as a transaction.
        // should fail if user is made at any point
        const user = await prisma.user.create({
            data: { email, passwordHash, handle, displayName }
        });

        const { accessToken, refreshToken } = authService.generateTokens(user.id, user.email, user.handle);
        await authService.storeRefreshToken(user.id, refreshToken);

        res.status(201).json({
            user: { id: user.id, email: user.email, handle: user.handle, displayName: user.displayName },
            accessToken,
            refreshToken,
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY,
        });
    } catch (error) {
        console.log(`Registration error: {error}`);
        res.status(500).json({error: 'Internal server error'});
    }
});

router.post('/login', validateLogin, async (req: Request, res: Response): Promise<void> => {
    const { email, password }: LoginDTO = req.body;
    try {
        const user = await prisma.user.findUnique({
            where: { email }
        });

        if (!user || !(await authService.verifyPassword(password, user.passwordHash))) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const { accessToken, refreshToken } = authService.generateTokens(user.id, user.email, user.handle);
        await authService.storeRefreshToken(user.id, refreshToken);

        res.json({
            user: { id: user.id, email: user.email, handle: user.handle, displayName: user.displayName},
            accessToken,
            refreshToken,
            expiresIn: process.env.ACCESS_TOKEN_EXPIRY
        });
    } catch (error) {
        console.log(`Error logging in: {error}`);
        res.status(500).json({ error: 'Interval server error'});
    }
});



router.post('/refresh', async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = req.body;
    if (!refreshToken) {
        res.status(401).json({ error: 'Refresh token is required'});
        return;
    }

    try {
        const storedToken = await prisma.refreshToken.findUnique({
            where: {token: refreshToken}
        });

        if (!storedToken || storedToken.expiresAt < new Date()) {
            res.status(403).json({ error: 'Invalid or expired token'});
            return;
        }

        jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!, async (error: any, decoded: any) => {
            if (error) {
                res.status(403).json({ error: 'Invalid refresh token'});
                return;
            }

            const user = await prisma.user.findUnique({ where: {id: decoded.userId }})
            if (!user) {
                res.status(403).json({ error: 'User not found'});
                return;
            }

            await authService.revokeRefreshToken(refreshToken);
            const { accessToken, refreshToken: newRefreshToken } = authService.generateTokens(user.id, user.email, user.handle);

            await authService.storeRefreshToken(user.id, newRefreshToken);
            res.json({ accessToken, refreshToken: newRefreshToken });
        });
    } catch (error) {
        console.log(`Error refreshing token: {error}`);
        res.status(500).json({error: `Internal server error`});
    }
});

router.post('/logout', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
    const { refreshToken } = req.body;
    if (refreshToken) {
        await authService.revokeRefreshToken(refreshToken);
    }
    res.json({message: 'Logged out successfully'});
});

export default router;
