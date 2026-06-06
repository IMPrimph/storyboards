/** Stable id generation (Web Crypto, available in Node and the browser). */
export const newId = (): string => crypto.randomUUID();
