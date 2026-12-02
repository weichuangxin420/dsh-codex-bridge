/** An operation failure with a stable code for the Client. */
export class BridgeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BridgeError';
    this.code = code;
  }
}

export function describe(error, fallback = 'operation_failed') {
  return {
    code: error instanceof BridgeError ? error.code : fallback,
    detail: (error instanceof Error ? error.message : String(error)).slice(0, 1600),
  };
}

export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
