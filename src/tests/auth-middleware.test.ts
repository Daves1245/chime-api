import { Request, Response, NextFunction } from 'express';
import { authenticateToken } from '../middleware/auth';
import { AuthRequest } from '../types/auth';
import jwt from 'jsonwebtoken';

describe('Authentication Middleware', () => {
  let mockRequest: Partial<AuthRequest>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction;

  // setup tests to use mock values
  beforeEach(() => {
    mockRequest = {
      headers: {}
    };
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    nextFunction = jest.fn();

    process.env.JWT_ACCESS_SECRET = 'test-secret';
  });

  // test authenticateToken()
  describe('authenticateToken', () => {
    it('should call next() with valid token', () => {
      const payload = { userId: '123', email: 'test@example.com', handle: 'testuser' };
      const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET!);

      mockRequest.headers = {
        authorization: `Bearer ${token}`
      };

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      setTimeout(() => {
        expect(nextFunction).toHaveBeenCalled();
        expect(mockRequest.user).toBeDefined();
        expect(mockRequest.user?.userId).toBe('user-123');
      }, 100);
    });

    it('should return 401 when no token is provided', () => {
      mockRequest.headers = {};

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(mockResponse.json).toHaveBeenCalledWith(
        expect.objectContaining({ error: expect.stringContaining('required') })
      );
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should return 401 when authorization header is malformed', () => {
      mockRequest.headers = {
        authorization: 'InvalidFormat'
      };

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      expect(mockResponse.status).toHaveBeenCalledWith(401);
      expect(nextFunction).not.toHaveBeenCalled();
    });

    it('should return 403 with invalid token', () => {
      mockRequest.headers = {
        authorization: 'Bearer invalid-token'
      };

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      setTimeout(() => {
        expect(mockResponse.status).toHaveBeenCalledWith(403);
        expect(mockResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({ error: expect.any(String) })
        );
        expect(nextFunction).not.toHaveBeenCalled();
      }, 100);
    });

    it('should return 401 with expired token', () => {
      const payload = { userId: '123', email: 'test@example.com', handle: 'testuser' };
      const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, { expiresIn: '-1s' });

      mockRequest.headers = {
        authorization: `Bearer ${token}`
      };

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      setTimeout(() => {
        expect(mockResponse.status).toHaveBeenCalledWith(401);
        expect(mockResponse.json).toHaveBeenCalledWith(
          expect.objectContaining({
            error: expect.stringContaining('expired'),
            code: 'TOKEN_EXPIRED'
          })
        );
        expect(nextFunction).not.toHaveBeenCalled();
      }, 100);
    });

    it('should extract user data from valid token', () => {
      const payload = {
        userId: 'user-123',
        email: 'user@example.com',
        handle: 'testuser'
      };
      const token = jwt.sign(payload, process.env.JWT_ACCESS_SECRET!);

      mockRequest.headers = {
        authorization: `Bearer ${token}`
      };

      authenticateToken(
        mockRequest as AuthRequest,
        mockResponse as Response,
        nextFunction
      );

      setTimeout(() => {
        expect(mockRequest.user).toEqual(expect.objectContaining({
          userId: 'user-123',
          email: 'user@example.com',
          handle: 'testuser'
        }));
      }, 100);
    });
  });
});
