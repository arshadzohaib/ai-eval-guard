import { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import {
  addTestCases,
  createDataset,
  deleteDataset,
  getDatasetById,
  listDatasets,
} from '../services/dataset.service';
import {
  createDatasetSchema,
  datasetIdParamSchema,
  parseTestCasesPayload,
} from '../validators/dataset.validator';

export const datasetsRouter = Router();

datasetsRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const datasets = await listDatasets();
    res.status(200).json(datasets);
  } catch (error) {
    next(error);
  }
});

datasetsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = datasetIdParamSchema.parse(req.params);
    const dataset = await getDatasetById(id);

    if (!dataset) {
      throw new AppError(404, 'Dataset not found');
    }

    res.status(200).json(dataset);
  } catch (error) {
    next(error);
  }
});

datasetsRouter.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const payload = createDatasetSchema.parse(req.body);
    const created = await createDataset(payload);
    res.status(201).json(created);
  } catch (error) {
    next(error);
  }
});

datasetsRouter.post('/:id/cases', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = datasetIdParamSchema.parse(req.params);
    const cases = parseTestCasesPayload(req.body);
    const inserted = await addTestCases(id, cases);

    if (!inserted) {
      throw new AppError(404, 'Dataset not found');
    }

    res.status(201).json({
      dataset_id: id,
      inserted_count: inserted.length,
      cases: inserted,
    });
  } catch (error) {
    next(error);
  }
});

datasetsRouter.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = datasetIdParamSchema.parse(req.params);
    const deleted = await deleteDataset(id);

    if (!deleted) {
      throw new AppError(404, 'Dataset not found');
    }

    res.status(200).json({ deleted: true, id });
  } catch (error) {
    next(error);
  }
});
