# OVE Mock Flag Registry

This is a local mock registry for Open Verifiable Engine flags, used for development and testing.

## Structure

```
mock-registry/
├── index.json              # Registry index/manifest
├── flags/                  # Individual flag definitions
│   ├── initial_c2pa_missing.json
│   ├── device_unverified.json
│   └── ...
└── README.md               # This file
```

## Usage

Flags are served as static JSON files from the `public/mock-registry` directory. When running the dev server, these files are accessible at:

- Registry index: `http://localhost:5173/mock-registry/index.json`
- Flag definition: `http://localhost:5173/mock-registry/flags/{flagId}.json`

## Flag JSON Schema

Each flag JSON file follows this structure:

```json
{
  "flagId": "string",
  "namespace": "string",
  "version": "string",
  "name": {
    "en": "string",
    "es": "string",
    "fr": "string",
    "de": "string"
  },
  "description": {
    "en": "string",
    ...
  },
  "severity": "critical" | "warning" | "info" | "pass",
  "category": "integrity" | "provenance" | "identity" | "graph",
  "scope": "public" | "private",
  "icon": "string",
  "remediation": {
    "en": "string",
    ...
  },
  "evidenceSchema": {
    "type": "string",
    "fields": {
      "fieldName": "string - description"
    }
  },
  "registryReference": "did:cheqd:mainnet:resource:...",
  "createdAt": "ISO8601 datetime",
  "updatedAt": "ISO8601 datetime"
}
```

## Adding New Flags

1. Create a new JSON file in `flags/` directory named `{flagId}.json`
2. Follow the schema above
3. Add the flag to `index.json` in the `flags` array
4. The flag will be automatically accessible via the registry link in the UI

## Production

In production, these mock files will be replaced with actual cheqd DID/DLR registry lookups. The frontend automatically detects localhost and uses the mock registry; in production it will use `https://resolver.cheqd.net/{registryReference}`.









