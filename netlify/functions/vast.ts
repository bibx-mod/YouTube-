import { resolveVastForSpot } from '../../src/utils/vastResolver';

interface NetlifyEvent {
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
}

export async function handler(event: NetlifyEvent) {
  try {
    const rawSpot = event.queryStringParameters?.spot || '6156748';
    const headers = event.headers || {};
    const ua = headers['user-agent'] || headers['User-Agent'] || '';
    const forwardedFor =
      headers['x-nf-client-connection-ip'] ||
      headers['x-forwarded-for'] ||
      headers['X-Forwarded-For'] ||
      '';
    const clientIp = forwardedFor.split(',')[0]?.trim() || '';

    const resolved = await resolveVastForSpot(rawSpot, {
      userAgent: ua,
      clientIp,
      hopTimeoutMs: 4000,
    });

    if (!resolved) {
      return {
        statusCode: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        },
        body: '',
      };
    }

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(resolved),
    };
  } catch {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
      body: '',
    };
  }
}
