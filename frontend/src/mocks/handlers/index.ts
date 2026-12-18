import { createAccountHandlers } from "./accounts";
import { createAdminHandlers } from "./admin";
import { createBiodataHandlers } from "./biodata";
import { createPlacementHandlers } from "./placements";
import { createStudentHandlers } from "./student";
import { createTpoAdminHandlers } from "./tpo-admin";

export function createHandlers(baseUrl = process.env.BACKEND_URL ?? "http://127.0.0.1:8000") {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return [
    ...createAccountHandlers(cleanBase),
    ...createBiodataHandlers(cleanBase),
    ...createPlacementHandlers(cleanBase),
    ...createStudentHandlers(cleanBase),
    ...createAdminHandlers(cleanBase),
    ...createTpoAdminHandlers(cleanBase),
  ];
}
