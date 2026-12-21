import { Project, YearsMetadataDoc } from '../types';

export class ApiConflictError extends Error {
  readonly status = 409;
  readonly code: string;
  readonly serverProject?: Project;

  constructor(message: string, code: string, serverProject?: Project) {
    super(message);
    this.name = 'ApiConflictError';
    this.code = code;
    this.serverProject = serverProject;
  }
}

export function isProjectConflictError(err: unknown): err is ApiConflictError {
  return (
    err instanceof ApiConflictError ||
    (Boolean(err) &&
      typeof err === 'object' &&
      (err as { code?: unknown }).code === 'VERSION_CONFLICT')
  );
}

/**
 * Safely parses a fetch Response expected to contain a JSON object payload.
 * Unlike a blind `try { json() } catch { return {} }`, this rejects HTTP 200 responses
 * whose body is HTML, empty, or malformed JSON (e.g. reverse-proxy / SPA fallback glitches)
 * so callers never receive `{}` and silently dereference `undefined` fields.
 */
export async function parseJsonApiPayload<T extends Record<string, unknown>>(
  response: Response,
  fallbackErrorMessage: string
): Promise<T> {
  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    if (!response.ok) {
      throw new Error(fallbackErrorMessage);
    }
    throw new Error('Respons server terputus. Silakan coba lagi.');
  }

  let parsed: unknown = null;
  let parseFailed = false;
  if (rawText.trim().length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parseFailed = true;
    }
  } else {
    parseFailed = true;
  }

  const payloadObj =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;

  if (!response.ok) {
    const message =
      payloadObj && typeof payloadObj.error === 'string' && payloadObj.error.trim()
        ? payloadObj.error.trim()
        : fallbackErrorMessage;
    if (response.status === 409 && payloadObj && payloadObj.code === 'VERSION_CONFLICT') {
      const serverProject =
        payloadObj.serverProject &&
        typeof payloadObj.serverProject === 'object' &&
        !Array.isArray(payloadObj.serverProject)
          ? (payloadObj.serverProject as Project)
          : undefined;
      throw new ApiConflictError(message, 'VERSION_CONFLICT', serverProject);
    }
    throw new Error(message);
  }

  if (parseFailed || !payloadObj) {
    throw new Error('Respons server tidak valid (bukan JSON). Silakan muat ulang halaman.');
  }

  return payloadObj as T;
}

/**
 * Validates and normalizes a YearsMetadataDoc from an API response.
 * Returns null if the payload is missing or does not contain a valid `years` array.
 */
export function normalizeYearsMetadata(raw: unknown): YearsMetadataDoc | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const candidate = raw as Partial<YearsMetadataDoc>;
  if (!Array.isArray(candidate.years)) {
    return null;
  }

  const years = candidate.years
    .filter((y): y is string => typeof y === 'string' && y.trim().length > 0)
    .map((y) => y.trim());

  const customYears = Array.isArray(candidate.customYears)
    ? candidate.customYears
        .filter((y): y is string => typeof y === 'string' && y.trim().length > 0)
        .map((y) => y.trim())
    : [];

  const backupHistory =
    candidate.backupHistory &&
    typeof candidate.backupHistory === 'object' &&
    !Array.isArray(candidate.backupHistory)
      ? candidate.backupHistory
      : undefined;

  return {
    ...candidate,
    years,
    customYears,
    ...(backupHistory ? { backupHistory } : {}),
    updatedAt:
      typeof candidate.updatedAt === 'string' && candidate.updatedAt.trim()
        ? candidate.updatedAt
        : new Date().toISOString(),
  };
}

/**
 * Pure, crash-proof React state updater for `yearsMetadata`.
 * Never throws inside React's `basicStateReducer` even if `incoming` is undefined/malformed.
 */
export function mergeYearsMetadataState(
  prev: YearsMetadataDoc | null,
  incoming: YearsMetadataDoc | null | undefined,
  options: { preserveStats?: boolean } = {}
): YearsMetadataDoc | null {
  const normalized = normalizeYearsMetadata(incoming);
  if (!normalized) {
    return prev;
  }

  if (!prev || !options.preserveStats) {
    return normalized;
  }

  return {
    ...prev,
    years: normalized.years,
    customYears: normalized.customYears,
    ...(normalized.backupHistory ? { backupHistory: normalized.backupHistory } : {}),
    ...(normalized.yearStats ? { yearStats: normalized.yearStats } : {}),
    ...(typeof normalized.databaseBytes === 'number'
      ? { databaseBytes: normalized.databaseBytes }
      : {}),
    ...(typeof normalized.storageLimitBytes === 'number'
      ? { storageLimitBytes: normalized.storageLimitBytes }
      : {}),
    updatedAt: normalized.updatedAt,
  };
}
