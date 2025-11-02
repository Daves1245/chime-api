import { Router, Request, Response } from 'express';
import { PrismaClient } from '../generated/prisma';
import { authenticateToken } from '../middleware/auth';
import { AuthRequest, UpdateProfileDTO } from '../types/auth';

const router = Router();
const prisma = new PrismaClient();

router.get('/me', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.userId },
            select: {
                id: true,
                email: true,
                handle: true,
                displayName: true,
                pfpUrl: true,
                bio: true,
                status: true,
            }
        });

        res.json(user);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error'});
    }
});

router.get('/:handle', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const user = await prisma.user.findUnique({
            where: { handle: req.params.handle },
            select: {
                id: true,
                handle: true,
                displayName: true,
                pfpUrl: true,
                bio: true,
                status: true,
            }
        });

        if (!user) {
            res.status(404).json({ error: 'User not found' });
            return;
        }

        res.json(user);
    } catch (error) {
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
