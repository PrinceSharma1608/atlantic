import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { mockServer } from "@/mocks/server";
import { resetMockDb } from "@/mocks/data/seed";

beforeAll(() => {
  mockServer.listen({ onUnhandledFrame: "error" });
});

afterEach(() => {
  cleanup();
  mockServer.resetHandlers();
  resetMockDb();
});

afterAll(() => {
  mockServer.close();
});
