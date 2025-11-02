# User Authentication & Profile Infrastructure Plan

## Overview
Implement JWT-based authentication with user profiles, custom handles, profile pictures, and secure login/registration flows.

## Infrastructure Components

### 1. Database Schema Updates (Prisma)

**User Model Extensions:**
```prisma
model User {
  id String @id @default(cuid())
  email String @unique  // NEW: For authentication
  passwordHash String   // NEW: Bcrypt hashed password
  handle String @unique // Already exists
  displayName String?   // NEW: Optional display name
  pfpUrl String?        // Already exists (profile picture URL)
  bio String?           // Already exists
  status String @default("offline")  // Already exists
  
  // NEW: Auth tracking
  emailVerified Boolean @default(false)
  verificationToken String?
  resetToken String?
  resetTokenExpiry DateTime?
  lastLogin DateTime?
  
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  
  // Existing relations
  friends User[] @relation("UserFriends")
  sentRequests Friendship[] @relation("RequestSender")
  receivedRequests Friendship[] @relation("RequestReceiver")
  blocking BlockedUser[] @relation("BlockingUser")
  blockedBy BlockedUser[] @relation("BlockedUser")
  
  // NEW: Refresh tokens
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id String @id @default(cuid())
  token String @unique
  userId String
  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime
  createdAt DateTime @default(now())
  
  @@index([userId])
  @@map("refresh_tokens")
}
```

### 2. NPM Dependencies

**Install packages:**
```bash
npm install bcryptjs jsonwebtoken
npm install --save-dev @types/bcryptjs @types/jsonwebtoken
```

**Optional (recommended):**
```bash
npm install express-validator  # Input validation
npm install express-rate-limit  # Rate limiting
npm install helmet              # Security headers
npm install @aws-sdk/client-s3  # For S3 profile pictures
```

### 3. Environment Variables

**Add to `.env`:**
```env
# JWT Configuration
JWT_ACCESS_SECRET=<strong-random-secret-32-chars>
JWT_REFRESH_SECRET=<different-strong-secret-32-chars>
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=7d

# Bcrypt Configuration
BCRYPT_ROUNDS=12

# AWS S3 (for profile pictures)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=<your-key>
AWS_SECRET_ACCESS_KEY=<your-secret>
S3_BUCKET_NAME=chime-profile-pictures
S3_BUCKET_URL=https://chime-profile-pictures.s3.amazonaws.com

# Email (optional - for verification)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<your-email>
SMTP_PASS=<app-password>
```

### 4. TypeScript Interfaces

**Create `src/types/auth.ts`:**
```typescript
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
```

### 5. Middleware

**Create `src/middleware/auth.ts`:**
```typescript
import { Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AuthRequest, AuthPayload } from '../types/auth';

export const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_ACCESS_SECRET!, (err, decoded) => {
    if (err) {
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
      }
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = decoded as AuthPayload;
    next();
  });
};
```

**Create `src/middleware/validation.ts`:**
```typescript
import { body, validationResult } from 'express-validator';
import { Request, Response, NextFunction } from 'express';

export const validateRegistration = [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[A-Za-z])(?=.*\d)/),
  body('handle').isLength({ min: 3, max: 20 }).matches(/^[a-zA-Z0-9_]+$/),
  (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    next();
  }
];

export const validateLogin = [
  body('email').isEmail().normalizeEmail(),
  body('password').exists(),
  (req: Request, res: Response, next: NextFunction) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }
    next();
  }
];
```

### 6. Auth Service

**Create `src/services/authService.ts`:**
```typescript
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '../generated/prisma';
import { AuthPayload } from '../types/auth';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12');

export const hashPassword = async (password: string): Promise<string> => {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
};

export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
  return bcrypt.compare(password, hash);
};

export const generateTokens = (userId: string, email: string, handle: string) => {
  const payload: AuthPayload = { userId, email, handle };
  
  const accessToken = jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: process.env.ACCESS_TOKEN_EXPIRY || '15m'
  });
  
  const refreshToken = jwt.sign({ userId }, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: process.env.REFRESH_TOKEN_EXPIRY || '7d'
  });
  
  return { accessToken, refreshToken };
};

export const storeRefreshToken = async (userId: string, token: string) => {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // 7 days
  
  await prisma.refreshToken.create({
    data: { userId, token, expiresAt }
  });
};

export const revokeRefreshToken = async (token: string) => {
  await prisma.refreshToken.delete({ where: { token } });
};
```

### 7. Auth Routes

**Create `src/routes/auth.ts`:**
```typescript
import { Router } from 'express';
import { PrismaClient } from '../generated/prisma';
import { validateRegistration, validateLogin } from '../middleware/validation';
import { authenticateToken } from '../middleware/auth';
import * as authService from '../services/authService';
import { RegisterDTO, LoginDTO, AuthRequest } from '../types/auth';

const router = Router();
const prisma = new PrismaClient();

// POST /api/auth/register
router.post('/register', validateRegistration, async (req, res) => {
  const { email, password, handle, displayName }: RegisterDTO = req.body;
  
  try {
    // Check if user exists
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { handle }] }
    });
    
    if (existing) {
      return res.status(409).json({ 
        error: existing.email === email ? 'Email already registered' : 'Handle already taken' 
      });
    }
    
    // Hash password
    const passwordHash = await authService.hashPassword(password);
    
    // Create user
    const user = await prisma.user.create({
      data: { email, passwordHash, handle, displayName }
    });
    
    // Generate tokens
    const { accessToken, refreshToken } = authService.generateTokens(user.id, user.email, user.handle);
    await authService.storeRefreshToken(user.id, refreshToken);
    
    res.status(201).json({
      user: { id: user.id, email: user.email, handle: user.handle, displayName: user.displayName },
      accessToken,
      refreshToken,
      expiresIn: process.env.ACCESS_TOKEN_EXPIRY
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/login
router.post('/login', validateLogin, async (req, res) => {
  const { email, password }: LoginDTO = req.body;
  
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    
    if (!user || !(await authService.verifyPassword(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    // Generate tokens
    const { accessToken, refreshToken } = authService.generateTokens(user.id, user.email, user.handle);
    await authService.storeRefreshToken(user.id, refreshToken);
    
    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() }
    });
    
    res.json({
      user: { id: user.id, email: user.email, handle: user.handle, displayName: user.displayName },
      accessToken,
      refreshToken,
      expiresIn: process.env.ACCESS_TOKEN_EXPIRY
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  
  if (!refreshToken) {
    return res.status(401).json({ error: 'Refresh token required' });
  }
  
  try {
    // Verify token exists in DB
    const storedToken = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
    
    if (!storedToken || storedToken.expiresAt < new Date()) {
      return res.status(403).json({ error: 'Invalid or expired refresh token' });
    }
    
    // Verify JWT
    jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!, async (err, decoded: any) => {
      if (err) {
        return res.status(403).json({ error: 'Invalid refresh token' });
      }
      
      const user = await prisma.user.findUnique({ where: { id: decoded.userId } });
      if (!user) {
        return res.status(403).json({ error: 'User not found' });
      }
      
      // Rotate tokens
      await authService.revokeRefreshToken(refreshToken);
      const { accessToken, refreshToken: newRefreshToken } = authService.generateTokens(
        user.id, user.email, user.handle
      );
      await authService.storeRefreshToken(user.id, newRefreshToken);
      
      res.json({ accessToken, refreshToken: newRefreshToken });
    });
  } catch (error) {
    console.error('Refresh error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticateToken, async (req: AuthRequest, res) => {
  const { refreshToken } = req.body;
  
  if (refreshToken) {
    await authService.revokeRefreshToken(refreshToken);
  }
  
  res.json({ message: 'Logged out successfully' });
});

export default router;
```

### 8. Profile Routes

**Create `src/routes/profile.ts`:**
```typescript
import { Router } from 'express';
import { PrismaClient } from '../generated/prisma';
import { authenticateToken } from '../middleware/auth';
import { AuthRequest, UpdateProfileDTO } from '../types/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/profile/me
router.get('/me', authenticateToken, async (req: AuthRequest, res) => {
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
        createdAt: true
      }
    });
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/profile/me
router.put('/me', authenticateToken, async (req: AuthRequest, res) => {
  const { displayName, bio, status }: UpdateProfileDTO = req.body;
  
  try {
    const user = await prisma.user.update({
      where: { id: req.user!.userId },
      data: { displayName, bio, status },
      select: {
        id: true,
        email: true,
        handle: true,
        displayName: true,
        pfpUrl: true,
        bio: true,
        status: true
      }
    });
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/profile/:handle
router.get('/:handle', async (req, res) => {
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
        createdAt: true
      }
    });
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
```

### 9. Profile Picture Upload Service

**Create `src/services/uploadService.ts`:**
```typescript
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import sharp from 'sharp';

const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!
  }
});

export const generateUploadUrl = async (userId: string, fileType: string): Promise<string> => {
  const key = `users/${userId}/profile.${fileType}`;
  const command = new PutObjectCommand({
    Bucket: process.env.S3_BUCKET_NAME,
    Key: key,
    ContentType: `image/${fileType}`
  });
  
  return getSignedUrl(s3Client, command, { expiresIn: 3600 });
};

export const processProfilePicture = async (buffer: Buffer): Promise<Buffer> => {
  return sharp(buffer)
    .resize(512, 512, { fit: 'cover' })
    .jpeg({ quality: 90 })
    .toBuffer();
};
```

### 10. Update App Configuration

**Update `src/app.ts`:**
```typescript
import authRoutes from './routes/auth';
import profileRoutes from './routes/profile';

// ... existing code ...

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
```

### 11. Database Migration

**Run Prisma migrations:**
```bash
npx prisma migrate dev --name add-authentication
npx prisma generate
```

### 12. Update Existing Routes

**Protect existing routes in `src/routes/servers.ts`, `src/routes/channels.ts`:**
```typescript
import { authenticateToken } from '../middleware/auth';

// Add to routes that should require authentication:
router.post('/', authenticateToken, async (req: AuthRequest, res) => {
  // Use req.user.userId for ownership
});
```

### 13. Testing Strategy

**Create `src/tests/auth.test.ts`:**
- Test registration with valid/invalid data
- Test login with correct/incorrect credentials
- Test token refresh flow
- Test protected routes without/with tokens
- Test token expiration handling

## Implementation Order

1. Update Prisma schema and run migrations
2. Install NPM dependencies
3. Create type definitions
4. Implement auth middleware
5. Create auth service layer
6. Build auth routes (register, login, refresh, logout)
7. Build profile routes
8. Update app.ts to mount new routes
9. Protect existing routes with authentication
10. Implement profile picture upload (S3)
11. Write comprehensive tests
12. Document API endpoints

## Security Checklist

- [ ] Use HTTPS in production
- [ ] Implement rate limiting on auth endpoints
- [ ] Add CORS configuration
- [ ] Use helmet for security headers
- [ ] Validate all user inputs
- [ ] Hash passwords with bcrypt (12 rounds)
- [ ] Use strong JWT secrets (32+ characters)
- [ ] Set appropriate token expiration times
- [ ] Store refresh tokens in database
- [ ] Implement token rotation on refresh
- [ ] Add email verification (optional)
- [ ] Implement password reset flow (optional)
- [ ] Log authentication events
- [ ] Scan uploaded files for malware
- [ ] Use presigned URLs for S3 uploads
- [ ] Implement account lockout after failed attempts

## Profile Picture Storage

**Recommendation: AWS S3**

Reasons:
- Scalability: Handles unlimited user growth
- Performance: CDN integration for global delivery
- Security: Built-in encryption and access controls
- Cost: Pay-as-you-go (~$2-5/month for 10K users)
- Reliability: 99.999999999% durability

**Alternative: Local storage**
Only viable for:
- Small-scale prototypes
- On-premises requirements
- Air-gapped environments

Not recommended for production due to scalability and availability limitations.