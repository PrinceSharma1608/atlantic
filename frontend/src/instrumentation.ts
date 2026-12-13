export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PUBLIC_USE_MOCKS === "true"
  ) {
    const { mockServer } = await import("@/mocks/server");
    mockServer.listen({ onUnhandledFrame: "bypass" });
  }
}
