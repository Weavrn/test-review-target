interface RetryConfig {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  backoffMultiplier?: number;
  jitter?: boolean;
}

interface RetryOptions extends RetryConfig {
  onRetry?: (attempt: number, error: Error, nextDelayMs: number) => void;
}

export class RetryError extends Error {
  constructor(
    message: string,
    public readonly lastError: Error,
    public readonly attempts: number
  ) {
    super(message);
    this.name = 'RetryError';
  }
}

export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    initialDelayMs = 100,
    maxDelayMs = 10000,
    backoffMultiplier = 2,
    jitter = true,
    onRetry,
  } = options;

  // Validate inputs
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new Error('maxAttempts must be a positive integer');
  }
  if (initialDelayMs < 0 || maxDelayMs < 0) {
    throw new Error('Delay values must be non-negative');
  }
  if (initialDelayMs > maxDelayMs) {
    throw new Error('initialDelayMs must be less than or equal to maxDelayMs');
  }
  if (backoffMultiplier <= 0) {
    throw new Error('backoffMultiplier must be greater than 0');
  }

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      if (attempt === maxAttempts) {
        throw new RetryError(
          `Failed after ${maxAttempts} attempts`,
          lastError,
          maxAttempts
        );
      }

      // Calculate delay with exponential backoff
      let delayMs = initialDelayMs * Math.pow(backoffMultiplier, attempt - 1);
      delayMs = Math.min(delayMs, maxDelayMs);

      // Add jitter to prevent thundering herd
      if (jitter) {
        delayMs = delayMs * (0.5 + Math.random() * 0.5);
      }

      delayMs = Math.round(delayMs);

      if (onRetry) {
        onRetry(attempt, lastError, delayMs);
      }

      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  // This should never be reached, but TypeScript needs it
  throw new RetryError(
    `Failed after ${maxAttempts} attempts`,
    lastError || new Error('Unknown error'),
    maxAttempts
  );
}

export class Retryable {
  constructor(
    private readonly fn: () => Promise<any>,
    private readonly options: RetryOptions = {}
  ) {}

  async execute<T>(): Promise<T> {
    return retry(this.fn, this.options);
  }
}
