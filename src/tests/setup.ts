import dotenv from 'dotenv';

// mock environment variables for testing
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'chime_test';
process.env.DB_USER = 'postgres';
process.env.DB_HOST = 'localhost';
process.env.DB_PASSWORD = 'postgres';
process.env.DB_PORT = '5432';

// mock jwt variables for testing
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.ACCESS_TOKEN_EXPIRY = '15m';
process.env.REFRESH_TOKEN_EXPIRY = '7d';
process.env.BCRYPT_ROUNDS = '10';
