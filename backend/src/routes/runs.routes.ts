import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import { createRateLimiter } from '../middleware/rateLimit';
import {
  createAndExecuteRun,
  getRunById,
  listRuns,
} from '../services/evalRunner.service';
import {
  createRunSchema,
  listRunsQuerySchema,
  runIdParamSchema,
} from '../validators/run.validator';

export const runsRouter = Router();

const runExecutionRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'eval-runs',
});

runsRouter.post(
  '/',
  runExecutionRateLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = createRunSchema.parse(req.body);
      const completedRun = await createAndExecuteRun(payload);
      res.status(201).json(completedRun);
    } catch (error) {
      next(error);
    }
  },
);

runsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { datasetId } = listRunsQuerySchema.parse(req.query);
    const runs = await listRuns(datasetId);
    res.status(200).json(runs);
  } catch (error) {
    next(error);
  }
});

runsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = runIdParamSchema.parse(req.params);
    const run = await getRunById(id);

    if (!run) {
      throw new AppError(404, 'Evaluation run not found');
    }

    res.status(200).json(run);
  } catch (error) {
    next(error);
  }
});
