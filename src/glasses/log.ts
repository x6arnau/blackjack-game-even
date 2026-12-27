// Stable "[twenty-one] ..." log lines. The simulator runner and HUD tests key off these.
export function wlog(message: string): void {
  console.log(`[twenty-one] ${message}`);
}

export function wwarn(message: string, error?: unknown): void {
  const detail = error instanceof Error ? ` (${error.message})` : '';
  console.warn(`[twenty-one] ${message}${detail}`);
}
