import type { Request, Response } from 'express';
import { AppError } from '@utils/AppError';
import { getCurrentUserId, parseId } from '@utils/request.utils';
import { parseLimit } from '@utils/pagination';
import connectionService from '@modules/connections/connection.service';
import { connectionListTypeSchema } from '@modules/connections/connection.validation';

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;
const MAX_OFFSET = 100_000;

const parseOffset = (value: unknown): number => {
  if (value === undefined) {
    return 0;
  }
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) > MAX_OFFSET
  ) {
    throw new AppError(400, 'Invalid offset');
  }
  return Number(value);
};

const getPageOptions = (req: Request) => ({
  limit: parseLimit(
    req.query.limit,
    DEFAULT_LIMIT,
    MAX_LIMIT,
    `Limit must be between 1 and ${MAX_LIMIT}`,
  ),
  offset: parseOffset(req.query.offset),
});

const buildPagination = (
  total: number,
  limit: number,
  offset: number,
  returned: number,
) => {
  const hasMore = offset + returned < total;
  return {
    total,
    hasMore,
    nextOffset: hasMore ? offset + returned : null,
  };
};

const connectionController = {
  discover: async (req: Request, res: Response) => {
    const search = req.query.search ?? '';
    if (typeof search !== 'string' || search.length > 100) {
      throw new AppError(400, 'Search must be 100 characters or fewer');
    }
    const { limit, offset } = getPageOptions(req);
    const result = await connectionService.discover(
      getCurrentUserId(req),
      search.trim(),
      limit,
      offset,
    );
    return res.json({
      success: true,
      data: result.data,
      pagination: buildPagination(
        result.total,
        limit,
        offset,
        result.data.length,
      ),
    });
  },

  getCounts: async (req: Request, res: Response) => {
    const data = await connectionService.getCounts(getCurrentUserId(req));
    return res.json({ success: true, data });
  },

  listPeople: async (req: Request, res: Response) => {
    const typeResult = connectionListTypeSchema.safeParse(
      req.query.type ?? 'followers',
    );
    if (!typeResult.success) {
      throw new AppError(400, 'Invalid connection list type');
    }
    const { limit, offset } = getPageOptions(req);
    const result = await connectionService.listPeople(
      getCurrentUserId(req),
      typeResult.data,
      limit,
      offset,
    );
    return res.json({
      success: true,
      data: result.data,
      pagination: buildPagination(
        result.total,
        limit,
        offset,
        result.data.length,
      ),
    });
  },

  follow: async (req: Request, res: Response) => {
    const result = await connectionService.follow(
      getCurrentUserId(req),
      parseId(req.params.userId, 'user ID'),
    );
    return res.status(201).json({ success: true, data: result });
  },

  unfollow: async (req: Request, res: Response) => {
    await connectionService.unfollow(
      getCurrentUserId(req),
      parseId(req.params.userId, 'user ID'),
    );
    return res.json({ success: true });
  },

  acceptRequest: async (req: Request, res: Response) => {
    await connectionService.acceptRequest(
      getCurrentUserId(req),
      parseId(req.params.userId, 'user ID'),
    );
    return res.json({ success: true });
  },

  rejectRequest: async (req: Request, res: Response) => {
    await connectionService.rejectRequest(
      getCurrentUserId(req),
      parseId(req.params.userId, 'user ID'),
    );
    return res.json({ success: true });
  },
};

export default connectionController;