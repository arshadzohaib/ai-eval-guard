import { Router, type NextFunction, type Request, type Response } from 'express';
import { compareRuns } from '../services/evalRunner.service';
import { compareQuerySchema } from '../validators/run.validator';

export const compareRouter = Router();

compareRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { runA, runB } = compareQuerySchema.parse(req.query);
    const comparison = await compareRuns(runA, runB);
    res.status(200).json(comparison);
  } catch (error) {
    next(error);
  }
});
