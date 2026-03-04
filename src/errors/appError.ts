export type ErrorCode =
  | "CONFIG_INVALID"
  | "MODEL_UNREACHABLE"
  | "MODEL_TIMEOUT"
  | "MODEL_RATE_LIMIT"
  | "MODEL_AUTH_FAILED"
  | "MODEL_BAD_RESPONSE"
  | "NETWORK_ERROR"
  | "STORAGE_ERROR"
  | "BUDGET_EXCEEDED"
  | "UNKNOWN_ERROR";

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly retriable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(
    code: ErrorCode,
    message: string,
    options?: {
      retriable?: boolean;
      details?: Record<string, unknown>;
      cause?: unknown;
    }
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.retriable = options?.retriable ?? false;
    this.details = options?.details;

    if (options?.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = options.cause;
    }
  }
}

export function toAppError(error: unknown, fallbackCode: ErrorCode, fallbackMessage: string): AppError {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof Error) {
    return new AppError(fallbackCode, `${fallbackMessage}: ${error.message}`, {
      retriable: false,
      cause: error
    });
  }
  return new AppError(fallbackCode, `${fallbackMessage}: ${String(error)}`, {
    retriable: false
  });
}

