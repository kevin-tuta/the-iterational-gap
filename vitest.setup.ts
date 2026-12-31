import { beforeEach } from "vitest";

/**
 * Lets the test worker answer Vitest between tests. Tests that never await anything hold the worker's thread, even
 * from one test to the next, and after 60 seconds without an answer Vitest fails the whole run with
 * `Timeout calling "onTaskUpdate"`, although every test passed.
 */
beforeEach(() => new Promise<void>((resolve) => setImmediate(resolve)));
