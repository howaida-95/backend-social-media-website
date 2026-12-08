import { AppError } from "@utils/AppError";

// Shared keyset cursor used to continue after the last item in a page.
export interface Cursor {
  createdAt: Date;
  id: number;
}

// Applies endpoint-specific defaults and caps to query-string page sizes.
export const parseLimit = (
  value: unknown,
  defaultLimit: number,
  maxLimit: number,
  maxLimitMessage = "Invalid limit",
): number => {
  if (value === undefined) {
    return defaultLimit;
  }
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw new AppError(400, "Invalid limit");
  }

  const limit = Number(value);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new AppError(400, maxLimitMessage);
  }
  return limit;
};

// Converts an opaque base64url cursor into the timestamp/id pair used by queries.
export const decodeCursor = (value: unknown): Cursor | null => {
  if (value === undefined) {
    return null;
  }
  if (
    typeof value !== "string" ||
    value.length > 512 ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new AppError(400, "Invalid cursor");
  }

  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    );
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("createdAt" in parsed) ||
      !("id" in parsed) ||
      typeof parsed.createdAt !== "string" ||
      typeof parsed.id !== "number" ||
      !Number.isSafeInteger(parsed.id) ||
      parsed.id < 1
    ) {
      throw new Error("Invalid cursor shape");
    }

    const createdAt = new Date(parsed.createdAt);
    if (Number.isNaN(createdAt.getTime())) {
      throw new Error("Invalid cursor date");
    }
    return { createdAt, id: parsed.id };
  } catch {
    throw new AppError(400, "Invalid cursor");
  }
};

// Encodes both sort fields so rows with matching timestamps remain unambiguous.
export const encodeCursor = ({ createdAt, id }: Cursor): string =>
  Buffer.from(
    JSON.stringify({
      createdAt: createdAt.toISOString(),
      id,
    }),
  ).toString("base64url");
