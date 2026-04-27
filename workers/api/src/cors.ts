const EXACT_ORIGINS = new Set([
  "https://mrrj.leonardchow.work",
  "https://salon.leonardchow.work"
]);

function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (EXACT_ORIGINS.has(origin)) return origin;
  if (/^http:\/\/localhost(?::\d+)?$/.test(origin)) return origin;
  return null;
}

export function corsHeaders(request: Request): HeadersInit {
  const origin = allowedOrigin(request.headers.get("Origin"));
  const headers: Record<string, string> = {
    "Vary": "Origin"
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return headers;
}

export function preflight(request: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

export function withCors(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders(request))) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
