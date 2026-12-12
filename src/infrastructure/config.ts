export const APP_NAME = "PUP-Sched";
export const CAMPUS_NAME = "PUP San Juan Campus";

/** Bump when the stored data shape changes; old data is re-seeded. */
export const DATA_VERSION = 2;
export const STORAGE_PREFIX = `pupsched:v${DATA_VERSION}:`;

/** Simulated network latency for the mock API gateway (ms). */
export const MOCK_LATENCY: [number, number] = [120, 320];

export const SESSION_HOURS = 8;

/** Demo password for every seeded account (prototype only). */
export const DEMO_PASSWORD = "demo1234";
