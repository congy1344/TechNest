const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8081";

export async function GET(request: Request) {
  const lastEventId = request.headers.get("last-event-id");
  const headers: Record<string, string> = { Accept: "text/event-stream" };
  if (lastEventId) headers["Last-Event-ID"] = lastEventId;

  const upstream = await fetch(`${BACKEND_URL}/api/catalog/flash-sales/stream`, {
    headers,
    cache: "no-store",
    signal: request.signal,
  });

  if (!upstream.ok || !upstream.body) {
    return new Response(null, { status: upstream.status || 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
