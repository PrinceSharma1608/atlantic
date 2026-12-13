import { setupWorker } from "msw/browser";
import { createHandlers } from "./handlers";

export function createBrowserMockWorker() {
  return setupWorker(...createHandlers(""));
}
