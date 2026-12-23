/** Milliseconds a message stays up: long enough to read once, and no longer. */
export const readFor = (text: string) => Math.min(5500, Math.max(2600, 1500 + text.length * 42))
