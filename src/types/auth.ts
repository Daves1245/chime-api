import { JwtPayload } from 'jsonwebtoken';
import { Request } from 'express';

export interface AuthPayload extends JwtPayload {
    userId: string;
    email: string;
    handle: string;
}

export interface AuthRequest extends Request {
    user?: AuthPayload;
}

export interface RegisterDTO {
    email: string;
    password: string;
    handle: string;
    displayName?: string;
}

export interface LoginDTO {
    email: string;
    password: string;
}

export interface UpdateProfileDTO {
    displayName?: string;
    bio?: string;
    status?: string;
}
