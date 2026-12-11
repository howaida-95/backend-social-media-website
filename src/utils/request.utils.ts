import { Request } from "express";
import { AppError } from "@utils/AppError";

export const getCurrentUserId = (req: Request): number => {
  if (!req.user) {
    throw new AppError(401, "Unauthorized");
  }
  return req.user.id;
};

export const parseId = (value: unknown, name: string): number => {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    throw new AppError(400, `Invalid ${name}`);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id)) {
    throw new AppError(400, `Invalid ${name}`);
  }
  return id;
};
