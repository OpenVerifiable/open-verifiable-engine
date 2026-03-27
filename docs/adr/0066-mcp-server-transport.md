---
ADR: 0066
Title: MCP server transport and engine integration
Date: 2026-03-26
Status: accepted
Priority: Phase-2
Principles: [modular_open_source, inclusive_integration]
Related_ADRs: [0064, 0063]
BusinessImpact: >-
  Agents can orchestrate signing through MCP tools without holding engine TLS certificates in the model context.
Alternatives:
  - stdio-only MCP (rejected: poor fit for hosted deployments)
  - Base64-only video transfer (rejected: impractical for large BMFF files)
Runbook: |
  Run `packages/ove-mcp-server` with `OVE_ENGINE_URL`, `OVE_ENGINE_API_KEY`, optional `OVE_MCP_BEARER` for SSE `?token=`. Set `OVE_MCP_PUBLIC_BASE_URL` to the MCP server’s public origin so `sign_video` returns one-time `signedDownloadUrl` (`GET /downloads/:token`, ~30m TTL); otherwise base64 is returned only when under `OVE_MCP_BASE64_MAX_BYTES`.
---

## Context

Automation clients need a standard tool surface (`sign_video`, `validate_manifest`, `check_health`) over HTTP.

## Decision

- Package: `@ove/mcp-server` using `@modelcontextprotocol/sdk` with **SSE** (`GET /mcp`, `POST /messages`) compatible with the SDK Express helper.
- Engine calls use **URL download** for `sign_video` input plus multipart to `/v1/sign`.
- Optional bearer `OVE_MCP_BEARER` checked as `?token=` on MCP routes.

## Consequences

- Separate process from the engine; shares API keys via `OVE_ENGINE_API_KEY`.

## Validation Checklist

- [x] Smoke test creates Express app
- [ ] Full MCP client roundtrip in CI (optional)
