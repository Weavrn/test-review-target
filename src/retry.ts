export interface RetryConfig {
  maxAttempts: number;
  initialDelayMs: number;
  maxDelayMs?: number;
  backoffMultiplier?: number; // default 2 (exponential)
  jitterFactor?: number; // 0-1, default 0.1
  timeoutMs?: number; // overall timeout
  shouldRetry?: (error: Error) => boolean; // custom retry logic
}

export class Retry {
  private readonly maxAttempts: number;
  private readonly initialDelayMs: number;
  private readonly maxDelayMs: number;
  private readonly backoffMultiplier: number;
  private readonly jitterFactor: number;
  private readonly timeoutMs: number | null;
  private readonly shouldRetry: (error: Error) => boolean;

  constructor(config: RetryConfig) {
    if (config.maxAttempts < 1) {
      throw new Error('maxAttempts must be at least 1');
    }
    if (config.initialDelayMs < 0) {
      throw new Error('initialDelayMs must be non-negative');
    }

    this.maxAttempts = config.maxAttempts;
    this.initialDelayMs = config.initialDelayMs;
    this.maxDelayMs = config.maxDelayMs ?? 30000;
    this.backoffMultiplier = config.backoffMultiplier ?? 2;
    this.jitterFactor = config.jitterFactor ?? 0.1;
    this.timeoutMs = config.timeoutMs ?? null;
    this.shouldRetry = config.shouldRetry ?? (() => true);
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const startTime = Date.now();
    let lastError: Error | undefined;

    for (let attempt = 0; attempt < this.maxAttempts; attempt++) {
      try {
        // Check overall timeout
        if (this.timeoutMs && Date.now() - startTime > this.timeoutMs) {
          throw new Error(
            `Operation timed out after ${this.timeoutMs}ms across ${attempt} attempts`
          );
        }

        return await fn();
      } catch (error) {
        lastError = error as Error;

        // Check if we should retry this error
        if (!this.shouldRetry(lastError)) {
          throw lastError;
        }

        // Don't delay after last attempt
        if (attempt < this.maxAttempts - 1) {
          const delayMs = this.calculateBackoffDelay(attempt);
          await this.sleep(delayMs);
        }
      }
    }

    throw new Error(
      `Failed after ${this.maxAttempts} attempts. Last error: ${lastError?.message}`
    );
  }

  private calculateBackoffDelay(attemptIndex: number): number {
    const exponentialDelay = this.initialDelayMs * Math.pow(this.backoffMultiplier, attemptIndex);
    const cappedDelay = Math.min(exponentialDelay, this.maxDelayMs);
    const jitter = cappedDelay * this.jitterFactor * (Math.random() - 0.5) * 2;
    return Math.max(0, cappedDelay + jitter);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Common retry strategies
export const RetryStrategies = {
  // Retry only on network/timeout errors
  networkOnly: (error: Error): boolean => {
    return (
      error.message.includes('ECONNREFUSED') ||
      error.message.includes('ETIMEDOUT') ||
      error.message.includes('ENOTFOUND') ||
      error.message.includes('timeout')
    );
  },

  // Retry on 5xx HTTP errors, not 4xx
  httpSafe: (error: Error): boolean => {
    const match = error.message.match(/HTTP (\d{3})/);
    if (!match) return true; // Retry non-HTTP errors
    const status = parseInt(match[1], 10);
    return status >= 500; // Only retry 5xx
  },

  // Retry on any error
  always: (): boolean => true,
};
