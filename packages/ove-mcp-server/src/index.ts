/**
 * OVE MCP server — SSE transport, tools call the engine HTTP API.
 */

import { createServer } from 'node:http';

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js';
import * as z from 'zod/v4';

import { EngineHttpClient } from './engine-client.js';
import { registerSignedAsset, takeSignedAsset } from './download-store.js';

const PORT = parseInt(process.env.OVE_MCP_PORT ?? '3100', 10);
const ENGINE_URL = process.env.OVE_ENGINE_URL ?? 'http://127.0.0.1:3000';
const MCP_BEARER = process.env.OVE_MCP_BEARER ?? '';
const ENGINE_API_KEY = process.env.OVE_ENGINE_API_KEY ?? '';
const PUBLIC_BASE = process.env.OVE_MCP_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? '';
const BASE64_MAX = parseInt(process.env.OVE_MCP_BASE64_MAX_BYTES ?? '524288', 10);

function extForMime(mime: string): string {
  if (mime === 'video/quicktime') return '.mov';
  if (mime === 'video/mp4') return '.mp4';
  return '.bin';
}

function assertBearer(req: { query?: Record<string, unknown> }): boolean {
  if (!MCP_BEARER) {
    return true;
  }
  const token =
    (req.query?.token as string | undefined) ??
    (req.query?.bearer as string | undefined);
  return token === MCP_BEARER;
}

function buildMcpServer(): McpServer {
  const client = new EngineHttpClient(ENGINE_URL, ENGINE_API_KEY || undefined);

  const server = new McpServer(
    { name: 'ove-mcp-server', version: '0.0.1' },
    { capabilities: {} },
  );

  server.registerTool(
    'sign_video',
    {
      description:
        'Download a video from URL, sign via OVE /v1/sign. Returns manifest hash; signed bytes as base64 (small files) and/or signedDownloadUrl when OVE_MCP_PUBLIC_BASE_URL is set.',
      inputSchema: z.object({
        videoUrl: z.string().url(),
        trustReport: z.record(z.string(), z.unknown()).optional(),
        forceBase64: z.boolean().optional(),
      }),
    },
    async ({ videoUrl, trustReport, forceBase64 }) => {
      const { signedBuffer, manifestSha256, mimeType } = await client.signVideo({
        videoUrl,
        trustReport,
      });
      const out: Record<string, unknown> = {
        ok: true,
        manifestSha256,
      };
      if (PUBLIC_BASE) {
        const ext = extForMime(mimeType);
        const { token, expiresAt } = registerSignedAsset(
          signedBuffer,
          mimeType,
          `signed-${Date.now()}${ext}`,
        );
        out.signedDownloadUrl = `${PUBLIC_BASE}/downloads/${token}`;
        out.downloadExpiresAt = new Date(expiresAt).toISOString();
      }
      const allowBase64 =
        forceBase64 === true || signedBuffer.length <= BASE64_MAX;
      if (allowBase64) {
        out.signedVideoBase64 = signedBuffer.toString('base64');
      } else if (!PUBLIC_BASE) {
        throw new Error(
          `Signed output (${signedBuffer.length} bytes) exceeds OVE_MCP_BASE64_MAX_BYTES (${BASE64_MAX}). Set OVE_MCP_PUBLIC_BASE_URL for one-time download URLs, or pass forceBase64 (not recommended for large files).`,
        );
      }
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(out),
          },
        ],
      };
    },
  );

  server.registerTool(
    'validate_manifest',
    {
      description: 'POST signed asset to /v1/validate',
      inputSchema: z.object({
        signedAssetBase64: z.string(),
        mimeType: z.string(),
      }),
    },
    async ({ signedAssetBase64, mimeType }) => {
      const r = await client.validateManifest({ signedAssetBase64, mimeType });
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: true, hasManifest: r.hasManifest }),
          },
        ],
      };
    },
  );

  server.registerTool(
    'check_health',
    {
      description: 'GET /health on the engine',
      inputSchema: z.object({}),
    },
    async () => {
      const h = await client.checkHealth();
      return {
        content: [{ type: 'text', text: JSON.stringify({ ok: true, status: h }) }],
      };
    },
  );

  return server;
}

export function createOveMcpApp() {
  const app = createMcpExpressApp();
  const transports: Record<string, SSEServerTransport> = {};

  app.get('/downloads/:token', (req, res) => {
    const entry = takeSignedAsset(req.params.token ?? '');
    if (!entry) {
      res.status(404).type('text/plain').send('Not found or expired');
      return;
    }
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${entry.filename.replace(/"/g, '')}"`,
    );
    res.send(entry.buffer);
  });

  app.get('/mcp', async (req, res) => {
    if (!assertBearer(req)) {
      res.status(401).send('Unauthorized');
      return;
    }
    const transport = new SSEServerTransport('/messages', res);
    const sessionId = transport.sessionId;
    transports[sessionId] = transport;
    transport.onclose = () => {
      delete transports[sessionId];
    };
    const server = buildMcpServer();
    await server.connect(transport);
  });

  app.post('/messages', async (req, res) => {
    if (!assertBearer(req)) {
      res.status(401).send('Unauthorized');
      return;
    }
    const sessionId = req.query.sessionId as string | undefined;
    if (!sessionId) {
      res.status(400).send('Missing sessionId');
      return;
    }
    const t = transports[sessionId];
    if (!t) {
      res.status(404).send('Session not found');
      return;
    }
    await t.handlePostMessage(req, res, req.body);
  });

  return app;
}

export function startMcpServer(): void {
  const app = createOveMcpApp();
  const httpServer = createServer(app);
  httpServer.listen(PORT, () => {
    console.log(`OVE MCP SSE listening on port ${PORT} (engine ${ENGINE_URL})`);
  });
}

