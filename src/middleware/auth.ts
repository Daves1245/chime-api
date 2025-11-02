import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest, AuthPayload } from '../types/auth';

export const authenticateToken = (req: AuthRequest, res: Response,
    next: NextFunction): void => {
        const authHeader = req.headers.authorization;
        const token = authHeader?.split(' ')[1];

        if (!token) {
            res.status(401).json({ error: 'Access token required'});
            return;
        }
        jwt.verify(token, process.env.JWT_ACCESS_SECRET!, (err: any, decoded: any) => {
            if (err) {
                if (err.name == 'TokenExpiredError') {
                    res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED'});
                    return;
                }
                res.status(403).json({error: 'Invalid Token'});
                return;
            }
            req.user = decoded as AuthPayload;
            next();
        });
}
