import { NextRequest } from "next/server";
import { forwardPublicAuthPost } from "@/lib/bff/public-auth-handler";

export async function POST(request: NextRequest) {
  return forwardPublicAuthPost(request, "/accounts/validate/");
}
