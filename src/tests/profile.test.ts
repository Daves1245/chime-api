import request from 'supertest';
import { PrismaClient } from '../generated/prisma';
import app from '../app';

const prisma = new PrismaClient();

describe('Profile Routes', () => {
  let accessToken: string;
  let userId: string;

  beforeEach(async () => {
    await prisma.refreshToken.deleteMany();
    await prisma.user.deleteMany();

    const response = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'test@example.com',
        password: 'password123',
        handle: 'testuser',
        displayName: 'Test User'
      });

    accessToken = response.body.accessToken;
    userId = response.body.user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('GET /profile/me', () => {
    it('should return current user profile', async () => {
      const response = await request(app)
        .get('/api/profile/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('email');
      expect(response.body).toHaveProperty('handle');
      expect(response.body.email).toBe('test@example.com');
      expect(response.body.handle).toBe('testuser');
    });

    it('should return 401 without access token', async () => {
      const response = await request(app)
        .get('/api/profile/me')
        .expect(401);

      expect(response.body.error).toContain('required');
    });

    it('should return 403 with invalid access token', async () => {
      const response = await request(app)
        .get('/api/profile/me')
        .set('Authorization', 'Bearer invalid-token')
        .expect(403);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('GET /profile/:handle', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/auth/register')
        .send({
          email: 'other@example.com',
          password: 'password123',
          handle: 'otheruser',
          displayName: 'Other User'
        });
    });

    it('should return user profile by handle', async () => {
      const response = await request(app)
        .get('/api/profile/otheruser')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('id');
      expect(response.body).toHaveProperty('handle');
      expect(response.body.handle).toBe('otheruser');
      expect(response.body.displayName).toBe('Other User');
    });

    it('should return 404 for non-existent user', async () => {
      const response = await request(app)
        .get('/api/profile/nonexistent')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);

      expect(response.body.error).toContain('not found');
    });

    it('should not include email in public profile', async () => {
      const response = await request(app)
        .get('/api/profile/otheruser')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).not.toHaveProperty('email');
    });

    it('should return 401 without access token', async () => {
      const response = await request(app)
        .get('/api/profile/otheruser')
        .expect(401);

      expect(response.body.error).toContain('required');
    });
  });
});
