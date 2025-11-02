import { Router } from 'express';
import { PrismaClient } from '../generated/prisma';
import { validateRegistration, validateLogin } from '../middleware/validation';
import { authenticateToken } from '../midleware/auth';
import * as authService from '../services/authService';
import { RegisterDTO, LoginDTO, AuthRequest } from '../types/auth';

const router = Router();
const prisma = new PrismaClient();

router.post('/register', validateRegistration, async (req, res) => {

});

router.post('/login', validateLogin, async (req, res) => {

});

router.post('/refresh', async (req, res) => {

});

router.post('/logout', authenticateToken, async (req: AuthRequest, res: Response) => {

});
