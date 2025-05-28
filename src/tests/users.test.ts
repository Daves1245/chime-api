import request from 'supertest';
import app from '../app';
import { clearDatabase, createTestUser } from './helpers';
import { User } from '../types';

describe('User Routes', () => {
    beforeEach(async () => {
        await clearDatabase();
    });

    describe('GET /api/users', () => {
        it('should return empty array when no users exist', async () => {
            const response = await request(app).get('/api/users');
            expect(response.status).toBe(200);
            expect(response.body).toEqual([]);
        });

        it('should return all users', async () => {
            const user = await createTestUser();
            const response = await request(app).get('/api/users');
            expect(response.status).toBe(200);
            expect(response.body).toHaveLength(1);
            expect(response.body[0].username).toBe(user.username);
        });
    });

    describe('POST /api/users', () => {
        it('should create a new user', async () => {
            const userData = {
                username: 'test',
                display_name: 'test123',
                avatar_url: 'https://example.com/avatar.jpg'
            };

            const response = await request(app)
                .post('/api/users')
                .send(userData);

            expect(response.status).toBe(201);
            expect(response.body.username).toBe(userData.username);
            expect(response.body.display_name).toBe(userData.display_name);
            expect(response.body.avatar_url).toBe(userData.avatar_url);
        });

        it('should fail when username is already taken', async () => {
            // First create a user
            await createTestUser({ username: 'test' });

            // Try to create another user with the same username
            const userData = {
                username: 'test',
                display_name: 'test456',
                avatar_url: 'https://example.com/avatar.jpg'
            };

            const response = await request(app)
                .post('/api/users')
                .send(userData);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/users/:id', () => {
        it('should return user by id', async () => {
            const user = await createTestUser();
            const response = await request(app).get(`/api/users/${user.id}`);
            expect(response.status).toBe(200);
            expect(response.body.username).toBe(user.username);
        });

        it('should return 404 for non-existent user', async () => {
            const response = await request(app)
                .get('/api/users/00000000-0000-0000-0000-000000000000');
            expect(response.status).toBe(404);
        });
    });

    describe('PUT /api/users/:id', () => {
        it('should update user', async () => {
            const user = await createTestUser();
            const updateData = {
                username: 'updateduser',
                display_name: 'Updated User',
                avatar_url: 'https://example.com/new-avatar.jpg'
            };

            const response = await request(app)
                .put(`/api/users/${user.id}`)
                .send(updateData);

            expect(response.status).toBe(200);
            expect(response.body.username).toBe(updateData.username);
            expect(response.body.display_name).toBe(updateData.display_name);
            expect(response.body.avatar_url).toBe(updateData.avatar_url);
        });

        it('should return 404 for non-existent user', async () => {
            const response = await request(app)
                .put('/api/users/00000000-0000-0000-0000-000000000000')
                .send({ username: 'test' });
            expect(response.status).toBe(404);
        });
    });

    describe('DELETE /api/users/:id', () => {
        it('should delete user', async () => {
            const user = await createTestUser();
            const response = await request(app).delete(`/api/users/${user.id}`);
            expect(response.status).toBe(200);

            const getResponse = await request(app).get(`/api/users/${user.id}`);
            expect(getResponse.status).toBe(404);
        });

        it('should return 404 for non-existent user', async () => {
            const response = await request(app)
                .delete('/api/users/00000000-0000-0000-0000-000000000000');
            expect(response.status).toBe(404);
        });
    });
});
