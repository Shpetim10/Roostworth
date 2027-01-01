const API_URL = process.env.ROOSTWORTH_API_URL ?? "http://127.0.0.1:8000";

async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  try {
    const { search } = new URL(request.url);
    const response = await fetch(`${API_URL}/${path.map(encodeURIComponent).join("/")}${search}`, {
      method: request.method,
      headers: { "content-type": "application/json" },
      body: request.method === "GET" ? undefined : await request.text(),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    return new Response(await response.text(), {
      status: response.status,
      headers: { "content-type": "application/json" },
    });
  } catch {
    return Response.json(
      { code: "service_unavailable", message: "The prediction service is not running.", field: null },
      { status: 503 },
    );
  }
}

export { forward as GET, forward as POST };
