import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest, AuthPayload } from '@types/auth';

export const authenticateToken = (req: AuthRequest, res: Response,
    next: NextFunction) => {
        const authHeader = req.headers.authorization;
        const token = authHeader?.split(' ')[1];

        if (!token) {
            return res.status(401).json({ error: 'Access token required'});
        }
        jwt.verify(token, process.env.JWT_ACCESS_SECRET!, (err, decoded) => {
            if (err) {
                if (err.name == 'TokenExpiredError') {
                    return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED'});
                }
                return res.status(403).json({error: 'Invalid Token'});
            }
            req.user = decoded as AuthPayload;
            next();
        });
}
