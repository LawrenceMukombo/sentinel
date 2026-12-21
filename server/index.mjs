import http from 'node:http';
import crypto from 'node:crypto';

const PORT = Number(process.env.SENTINEL_API_PORT || 4010);
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 60;

const ipBuckets = new Map();

const GSB_CATALOG_STUB = [
  { contractCode: 'GSB-SVC-ZICTA-TELECOM-V1', domain: 'ZICTA / Telecom Regulator', status: 'Sandbox', maxDateRangeDays: 30 },
  { contractCode: 'GSB-SVC-ISP-SUBSCRIBER-V1', domain: 'ISP Liaison', status: 'Sandbox', maxDateRangeDays: 14 },
  { contractCode: 'GSB-SVC-MOMO-PRESERVE-V1', domain: 'Mobile-Money Provider Liaison', status: 'Sandbox', maxDateRangeDays: 14 },
  { contractCode: 'GSB-SVC-IMM-TRAVEL-V1', domain: 'Immigration', status: 'Onboarding', maxDateRangeDays: 30 },
  { contractCode: 'GSB-SVC-PASS-VALIDITY-V1', domain: 'Passport Authority', status: 'Sandbox', maxDateRangeDays: 7 },
  { contractCode: 'GSB-SVC-NRC-IDENTITY-V1', domain: 'NRC / Civil Registration', status: 'Degraded', maxDateRangeDays: 1 },
  { contractCode: 'GSB-SVC-AVIATION-LIAISON-V1', domain: 'Airport / Aviation Liaison', status: 'Offline', maxDateRangeDays: 2 },
];

function isRateLimited(clientIp) {
  const now = Date.now();
  const timestamps = (ipBuckets.get(clientIp) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  timestamps.push(now);
  ipBuckets.set(clientIp, timestamps);
  return timestamps.length > RATE_LIMIT_MAX_REQUESTS;
}

function sendJson(res, statusCode, payload, correlationId) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Sentinel-Mode': 'SANDBOX',
    'X-Correlation-Id': correlationId,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Permissions-Policy': 'geolocation=(self), camera=(), microphone=()',
  });
  res.end(JSON.stringify(payload, null, 2));
}

const server = http.createServer((req, res) => {
  const correlationId = String(req.headers['x-correlation-id'] || crypto.randomUUID());
  const clientIp = req.socket.remoteAddress || 'unknown';

  if (isRateLimited(clientIp)) {
    return sendJson(
      res,
      429,
      {
        success: false,
        message: 'Rate limit exceeded. Please wait before retrying.',
        code: 'RATE_LIMIT_EXCEEDED',
      },
      correlationId
    );
  }

  if (req.method !== 'GET') {
    return sendJson(
      res,
      405,
      {
        success: false,
        message: 'Method not allowed on Sandbox stub.',
        code: 'METHOD_NOT_ALLOWED',
      },
      correlationId
    );
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (url.pathname === '/api/v1/health') {
    return sendJson(
      res,
      200,
      {
        success: true,
        message: 'Sentinel Sandbox API stub operational.',
        data: {
          mode: 'SANDBOX',
          gsbConnectedLive: false,
          timestamp: new Date().toISOString(),
        },
      },
      correlationId
    );
  }

  if (url.pathname === '/api/v1/gsb/contracts') {
    return sendJson(
      res,
      200,
      {
        success: true,
        message: 'GSB service contract catalog (mock/sandbox only).',
        data: GSB_CATALOG_STUB,
      },
      correlationId
    );
  }

  return sendJson(
    res,
    404,
    {
      success: false,
      message: 'Endpoint not found on Sentinel Sandbox stub.',
      code: 'NOT_FOUND',
    },
    correlationId
  );
});

server.listen(PORT, () => {
  console.log(`[Sentinel Sandbox API] Listening on http://localhost:${PORT} (SANDBOX MODE)`);
});
