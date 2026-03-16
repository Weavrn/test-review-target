export class Retry {
  private maxAttempts: number;
  private delayMs: number;

  constructor(maxAttempts: number, delayMs: number) {
    this.maxAttempts = maxAttempts;
    this.delayMs = delayMs;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error | undefined;
    for (let i = 0; i < this.maxAttempts; i++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        if (i < this.maxAttempts - 1) {
          await new Promise(resolve => setTimeout(resolve, this.delayMs));
        }
      }
    }
    throw lastError;
  }
}
