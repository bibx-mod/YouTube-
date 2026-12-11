import { resolveVastForSpot } from '../src/utils/vastResolver';

interface VercelLikeRequest {
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  url?: string;
}

interface VercelLikeResponse {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
}

function getHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  key: string
): string {
  const val = headers?.[key];
  if (Array.isArray(val)) return val[0] || '';
  return val || '';
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');

  try {
    let rawSpot = '6156748';
    const qSpot = req.query?.spot;
    if (typeof qSpot === 'string') {
      rawSpot = qSpot;
    } else if (Array.isArray(qSpot) && qSpot[0]) {
      rawSpot = qSpot[0];
    } else if (req.url) {
      const parsed = new URL(req.url, 'https://localhost');
      rawSpot = parsed.searchParams.get('spot') || '6156748';
    }

    const ua = getHeader(req.headers, 'user-agent');
    const forwardedFor = getHeader(req.headers, 'x-forwarded-for');
    const clientIp = forwardedFor.split(',')[0]?.trim() || '';

    const resolved = await resolveVastForSpot(rawSpot, {
      userAgent: ua,
      clientIp,
      hopTimeoutMs: 4000,
    });

    if (!resolved) {
      res.statusCode = 204;
      res.end();
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(resolved));
  } catch {
    res.statusCode = 204;
    res.end();
  }
}
