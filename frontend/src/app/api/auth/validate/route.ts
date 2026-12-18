import { NextRequest } from "next/server";
import { API_ROUTES } from "@/lib/api/routes";
import { forwardPublicAuthPost } from "@/lib/bff/public-auth-handler";

export async function POST(request: NextRequest) {
  return forwardPublicAuthPost(request, API_ROUTES.accounts.validate);
}
