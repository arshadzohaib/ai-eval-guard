import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

interface ErrorResponseBody {
  error: string;
  details?: unknown;
}

export function notFoundHandler(_req: Request, res: Response): void {
  const body: ErrorResponseBody = { error: 'Route not found' };
  res.status(404).json(body);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    const body: ErrorResponseBody = {
      error: 'Validation failed',
      details: err.flatten(),
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof AppError) {
    const body: ErrorResponseBody =
      err.details !== undefined
        ? { error: err.message, details: err.details }
        : { error: err.message };
    res.status(err.statusCode).json(body);
    return;
  }

  console.error('[server] Unhandled error:', err);
  const body: ErrorResponseBody = { error: 'Internal server error' };
  res.status(500).json(body);
}
