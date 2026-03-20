#!/usr/bin/env tsx
/**
 * Minimal C2PA API Server
 * 
 * Provides HTTP endpoints for C2PA signing and validation.
 * Uses example SSL.com certificates from examples/ directory.
 */

import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import { C2paSigner, C2paReader, AssetProcessor } from './packages/ove-c2pa/dist/index.js';
import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { loadTrustProfile, loadFlagRegistry, assertSchemaSetup, validateAgainstSchema } from './src/schema-loader.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnvFile(filePath: string) {
  if (!existsSync(filePath)) {
    return;
  }

  const content = readFileSync(filePath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    const separatorIndex = line.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, '');

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(join(process.cwd(), '.env.local'));
loadEnvFile(join(process.cwd(), '.env'));

const PORT = parseInt(process.env.PORT || '3000');
const HOST = process.env.HOST || '0.0.0.0';

// Paths to example certificates
const CERT_PATH = join(process.cwd(), 'examples', 'certificate.pem');
const KEY_PATH = join(process.cwd(), 'examples', 'private_key.pk8.pem');

type Primitive = string | number | boolean | null;
type Dict = Record<string, Primitive | Primitive[] | Dict | Dict[] | null | undefined>;

type EvaluatePayload = {
  asset?: Dict;
  file_url?: string;
  profile_id?: string;
  org_values?: Dict;
  editor_context?: Dict;
};

type EvaluatorSidecarResponse = {
  report?: unknown;
  flags?: unknown[];
};

type FlagTypeDefinition = {
  flag_type_id: string;
  indicator_id: string;
  severity: 'high' | 'medium' | 'low' | 'info';
  message: string;
  remediation_guidance: string;
  remediation_url: string;
};

type MockFlag = {
  flag_id: string;
  flag_type_id: string;
  indicator_id: string;
  severity: 'high' | 'medium' | 'low' | 'info';
  message: string;
  remediation_guidance: string;
  remediation_url: string;
  status: 'open' | 'resolved' | 'acknowledged';
  resolved_by: number | null;
  resolved_at: string | null;
  resolved_via: 'sidebar_input' | 're_evaluation' | null;
  acknowledged: boolean;
  acknowledged_by: number | null;
  acknowledged_at: string | null;
};

function sha256(value: string) {
  return `sha256:${createHash('sha256').update(value).digest('hex')}`;
}

function asString(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function asBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') {
    return value;
  }

  return null;
}

function getFlagType(flagRegistry: { flag_types?: FlagTypeDefinition[] }, flagTypeId: string): FlagTypeDefinition {
  const match = flagRegistry.flag_types?.find((flagType) => flagType.flag_type_id === flagTypeId);

  if (!match) {
    throw new Error(`Flag type not found in registry: ${flagTypeId}`);
  }

  return match;
}

function toUuid(value: string) {
  const hex = createHash('sha256').update(value).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

function createMockFlag(flagRegistry: { flag_types?: FlagTypeDefinition[] }, flagTypeId: string): MockFlag {
  const flagType = getFlagType(flagRegistry, flagTypeId);
  const flagId = `${flagTypeId}:${flagType.indicator_id}`;

  return {
    flag_id: toUuid(flagId),
    flag_type_id: flagType.flag_type_id,
    indicator_id: flagType.indicator_id,
    severity: flagType.severity,
    message: flagType.message,
    remediation_guidance: flagType.remediation_guidance,
    remediation_url: flagType.remediation_url,
    status: 'open',
    resolved_by: null,
    resolved_at: null,
    resolved_via: null,
    acknowledged: false,
    acknowledged_by: null,
    acknowledged_at: null
  };
}

function buildMockIndicatorSet(body: EvaluatePayload) {
  const asset = (body.asset ?? {}) as Dict;
  const orgValues = (body.org_values ?? {}) as Dict;
  const editorContext = (body.editor_context ?? {}) as Dict;
  const fileUrl = asString(asset.file_url ?? body.file_url) ?? 'unknown-file';
  const fileHash = asString(asset.file_hash) ?? sha256(fileUrl);
  const fileType = asString(asset.mime_type) ?? 'image/jpeg';
  const c2paManifestPresent = Boolean(asset.c2pa_manifest_present ?? false);
  const c2paManifestValid = c2paManifestPresent ? Boolean(asset.c2pa_manifest_valid ?? false) : null;

  return {
    schema_version: '0.1.0',
    extraction_timestamp: new Date().toISOString(),
    extraction_source: 'mixed',
    asset_ref: {
      attachment_id: typeof asset.attachment_id === 'number' ? asset.attachment_id : null,
      file_hash: fileHash,
      file_type: fileType,
    },
    c2pa_manifest_present: c2paManifestPresent,
    c2pa_manifest_valid: c2paManifestValid,
    indicators: {
      best_practices: {
        funding_sources: Array.isArray(orgValues.funding_sources) ? orgValues.funding_sources : [],
        mission_statement: asString(orgValues.mission_statement),
        ethics_policy_url: asString(orgValues.ethics_policy_url),
        editorial_standards_url: asString(orgValues.editorial_standards_url),
        corrections_policy_url: asString(orgValues.corrections_policy_url),
        conflict_of_interest_policy: asString(orgValues.conflict_of_interest_policy),
        ownership_structure: asString(orgValues.ownership_structure),
      },
      journalist_expertise: {
        creator_name: asString(editorContext.creator_name),
        creator_contact: asString(editorContext.creator_contact),
        creator_role: asString(editorContext.creator_role),
        creator_bio_url: null,
        creator_expertise_areas: null,
        creator_publication_history_url: null,
      },
      type_of_work: {
        content_type_label: null,
        content_type_definition_url: null,
        is_labeled: null,
      },
      references: {
        source_attribution: asString(editorContext.source_attribution),
        original_source_url: asString(editorContext.original_source_url),
        provenance_chain_depth: typeof asset.provenance_chain_depth === 'number' ? asset.provenance_chain_depth : 0,
        supporting_materials_urls: null,
      },
      methods: {
        capture_method: asString(editorContext.capture_method) ?? 'unknown',
        capture_device: asString(asset.capture_device),
        capture_timestamp: asString(asset.capture_timestamp),
        editing_history: Array.isArray(asset.editing_history) ? asset.editing_history : null,
        reporting_methodology_url: null,
        story_priority_rationale: asString(editorContext.methodology_note),
      },
      locally_sourced: {
        capture_latitude: typeof asset.capture_latitude === 'number' ? asset.capture_latitude : null,
        capture_longitude: typeof asset.capture_longitude === 'number' ? asset.capture_longitude : null,
        capture_location_name: asString(editorContext.capture_location_name) ?? asString(asset.capture_location_name),
        on_scene_claimed: asBoolean(editorContext.on_scene_claimed),
        community_knowledge_signals: null,
      },
      diverse_voices: {
        diversity_commitment_url: asString(orgValues.diversity_commitment_url),
        diversity_report_url: asString(orgValues.diversity_report_url),
        source_diversity_signals: null,
      },
      actionable_feedback: {
        feedback_mechanism_url: asString(orgValues.feedback_mechanism_url),
        feedback_mechanism_type: asString(orgValues.feedback_mechanism_type),
        corrections_process_url: asString(orgValues.corrections_process_url),
        reader_engagement_policy_url: asString(orgValues.reader_engagement_policy_url),
      },
    },
  };
}

function isProvided(value: unknown) {
  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === 'string') {
    return value.trim() !== '';
  }

  return true;
}

function mergeIndicatorBranch<T extends Record<string, unknown>>(base: T, overrides: Record<string, unknown> = {}) {
  const merged: Record<string, unknown> = { ...base };

  for (const [key, value] of Object.entries(overrides)) {
    if (isProvided(value)) {
      merged[key] = value;
    }
  }

  return merged as T;
}

function mergeExtractedIndicatorSet(extracted: any, body: EvaluatePayload) {
  const base = buildMockIndicatorSet(body) as any;
  const extractedIndicators = extracted?.indicators ?? {};

  return {
    ...base,
    schema_version: extracted?.schema_version ?? base.schema_version,
    extraction_timestamp: extracted?.extraction_timestamp ?? base.extraction_timestamp,
    extraction_source: ['c2pa', 'exif', 'mixed'].includes(extracted?.extraction_source) ? extracted.extraction_source : 'mixed',
    asset_ref: {
      ...base.asset_ref,
      ...(extracted?.asset_ref ?? {}),
      file_hash: asString(extracted?.asset_ref?.file_hash) ?? base.asset_ref.file_hash,
      file_type: asString(extracted?.asset_ref?.file_type) ?? base.asset_ref.file_type,
    },
    c2pa_manifest_present: typeof extracted?.c2pa_manifest_present === 'boolean' ? extracted.c2pa_manifest_present : base.c2pa_manifest_present,
    c2pa_manifest_valid: typeof extracted?.c2pa_manifest_valid === 'boolean' ? extracted.c2pa_manifest_valid : base.c2pa_manifest_valid,
    indicators: {
      best_practices: mergeIndicatorBranch(extractedIndicators.best_practices ?? {}, base.indicators.best_practices),
      journalist_expertise: mergeIndicatorBranch(extractedIndicators.journalist_expertise ?? {}, base.indicators.journalist_expertise),
      type_of_work: mergeIndicatorBranch(extractedIndicators.type_of_work ?? {}, base.indicators.type_of_work),
      references: mergeIndicatorBranch(extractedIndicators.references ?? {}, base.indicators.references),
      methods: mergeIndicatorBranch(extractedIndicators.methods ?? {}, base.indicators.methods),
      locally_sourced: mergeIndicatorBranch(extractedIndicators.locally_sourced ?? {}, base.indicators.locally_sourced),
      diverse_voices: mergeIndicatorBranch(extractedIndicators.diverse_voices ?? {}, base.indicators.diverse_voices),
      actionable_feedback: mergeIndicatorBranch(extractedIndicators.actionable_feedback ?? {}, base.indicators.actionable_feedback),
    },
  };
}

function redactSensitiveIndicatorFields(indicatorSet: any) {
  if (!indicatorSet || typeof indicatorSet !== 'object') {
    return indicatorSet;
  }

  const clone = JSON.parse(JSON.stringify(indicatorSet));
  const locallySourced = clone?.indicators?.locally_sourced;

  if (locallySourced && typeof locallySourced === 'object') {
    locallySourced.capture_latitude = null;
    locallySourced.capture_longitude = null;
  }

  return clone;
}

async function fetchEvaluatorReport(indicators: any, profile: Dict): Promise<EvaluatorSidecarResponse | null> {
  const evaluatorUrl = process.env.PROFILE_EVALUATOR_URL || 'http://localhost:3002';

  try {
    const response = await fetch(`${evaluatorUrl}/evaluate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        indicators,
        trust_indicator_set: indicators,
        profile,
      }),
    });

    if (!response.ok) {
      return null;
    }

    const json = await response.json();

    const report = json?.report ?? json?.trust_report;
    const flags = Array.isArray(json?.flags) ? json.flags : Array.isArray(json?.flag_instances) ? json.flag_instances : [];

    if (!report || !Array.isArray(flags)) {
      return null;
    }

    return { report, flags };
  } catch {
    return null;
  }
}

async function validateEvaluateResponse(evaluation: { indicators: unknown; flags: unknown[]; report: unknown }) {
  const indicatorsValidation = await validateAgainstSchema(evaluation.indicators, 'trust-indicator-set');
  if (!indicatorsValidation.valid) {
    throw new Error(`TrustIndicatorSet validation failed: ${indicatorsValidation.error}`);
  }

  for (const flag of evaluation.flags) {
    const flagValidation = await validateAgainstSchema(flag, 'flag-instance');
    if (!flagValidation.valid) {
      throw new Error(`FlagInstance validation failed: ${flagValidation.error}`);
    }
  }

  const reportValidation = await validateAgainstSchema(evaluation.report, 'trust-report');
  if (!reportValidation.valid) {
    throw new Error(`TrustReport validation failed: ${reportValidation.error}`);
  }
}

async function validateReceiptResponse(receipt: unknown) {
  const receiptValidation = await validateAgainstSchema(receipt, 'evidence-reliability-receipt');
  if (!receiptValidation.valid) {
    throw new Error(`EvidenceReliabilityReceipt validation failed: ${receiptValidation.error}`);
  }
}

async function fetchExtractedIndicators(body: EvaluatePayload) {
  const asset = (body.asset ?? {}) as Dict;
  const extractorUrl = process.env.INDICATOR_EXTRACTOR_URL || 'http://localhost:3001';
  const filePath = asString(asset.file_path);
  const fileUrl = asString(asset.file_url ?? body.file_url);
  let fileBytes: Uint8Array;
  let fileName = 'asset.bin';

  if (filePath && existsSync(filePath)) {
    fileBytes = readFileSync(filePath);
    fileName = filePath.split(/[/\\]/).pop() || fileName;
  } else if (fileUrl) {
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch asset from ${fileUrl}: ${response.status}`);
    }
    fileBytes = new Uint8Array(await response.arrayBuffer());
    fileName = fileUrl.split('/').pop()?.split('?')[0] || fileName;
  } else {
    throw new Error('No file_path or file_url available for extraction');
  }

  const form = new FormData();
  form.append('file', new Blob([fileBytes]), fileName);

  const response = await fetch(`${extractorUrl}/extract`, {
    method: 'POST',
    body: form,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`indicator-extractor failed: ${response.status} ${errorText}`);
  }

  return response.json();
}

function buildMockEvaluation(body: EvaluatePayload, profile: Dict, flagRegistry: { flag_types?: FlagTypeDefinition[] }, indicatorSetOverride?: any) {
  const indicators = indicatorSetOverride ?? buildMockIndicatorSet(body);
  const flags: MockFlag[] = [];

  if (!indicators.indicators.best_practices.ethics_policy_url && !indicators.indicators.best_practices.editorial_standards_url) {
    flags.push(createMockFlag(flagRegistry, 'missing_ethics_policy'));
  }

  if (!indicators.indicators.journalist_expertise.creator_name) {
    flags.push(createMockFlag(flagRegistry, 'missing_creator_name'));
  }

  if (!indicators.indicators.references.source_attribution && indicators.indicators.references.provenance_chain_depth === 0) {
    flags.push(createMockFlag(flagRegistry, 'no_source_attribution'));
  }

  if (!indicators.c2pa_manifest_present) {
    flags.push(createMockFlag(flagRegistry, 'no_c2pa_manifest'));
  }

  if (indicators.c2pa_manifest_present && indicators.c2pa_manifest_valid === false) {
    flags.push(createMockFlag(flagRegistry, 'invalid_c2pa_manifest'));
  }

  if (indicators.indicators.methods.capture_method === 'unknown' && !indicators.indicators.methods.editing_history) {
    flags.push(createMockFlag(flagRegistry, 'unknown_capture_method'));
  }

  if (!indicators.indicators.diverse_voices.diversity_commitment_url) {
    flags.push(createMockFlag(flagRegistry, 'no_diversity_commitment'));
  }

  if (!indicators.indicators.actionable_feedback.feedback_mechanism_url && !indicators.indicators.actionable_feedback.corrections_process_url) {
    flags.push(createMockFlag(flagRegistry, 'no_feedback_mechanism'));
  }

  const indicatorResults = [
    { indicator_id: 'best_practices', status: flags.some((flag) => flag.indicator_id === 'best_practices') ? 'flagged' : 'pass', evaluated_fields: ['ethics_policy_url', 'editorial_standards_url'], flags: flags.filter((flag) => flag.indicator_id === 'best_practices').map((flag) => flag.flag_type_id) },
    { indicator_id: 'journalist_expertise', status: flags.some((flag) => flag.indicator_id === 'journalist_expertise') ? 'flagged' : 'pass', evaluated_fields: ['creator_name'], flags: flags.filter((flag) => flag.indicator_id === 'journalist_expertise').map((flag) => flag.flag_type_id) },
    { indicator_id: 'type_of_work', status: 'not_evaluable', evaluated_fields: [], flags: [] },
    { indicator_id: 'references', status: flags.some((flag) => flag.indicator_id === 'references') ? 'flagged' : 'pass', evaluated_fields: ['source_attribution', 'provenance_chain_depth', 'c2pa_manifest_present'], flags: flags.filter((flag) => flag.indicator_id === 'references').map((flag) => flag.flag_type_id) },
    { indicator_id: 'methods', status: flags.some((flag) => flag.indicator_id === 'methods') ? 'flagged' : 'pass', evaluated_fields: ['capture_method'], flags: flags.filter((flag) => flag.indicator_id === 'methods').map((flag) => flag.flag_type_id) },
    { indicator_id: 'locally_sourced', status: 'not_evaluable', evaluated_fields: ['capture_location_name', 'on_scene_claimed'], flags: [] },
    { indicator_id: 'diverse_voices', status: flags.some((flag) => flag.indicator_id === 'diverse_voices') ? 'flagged' : 'pass', evaluated_fields: ['diversity_commitment_url'], flags: flags.filter((flag) => flag.indicator_id === 'diverse_voices').map((flag) => flag.flag_type_id) },
    { indicator_id: 'actionable_feedback', status: flags.some((flag) => flag.indicator_id === 'actionable_feedback') ? 'flagged' : 'pass', evaluated_fields: ['feedback_mechanism_url', 'corrections_process_url'], flags: flags.filter((flag) => flag.indicator_id === 'actionable_feedback').map((flag) => flag.flag_type_id) },
  ];

  const profileHash = sha256(JSON.stringify(profile));

  return {
    indicators,
    flags,
    report: {
      schema_version: '0.1.0',
      evaluation_timestamp: new Date().toISOString(),
      profile_id: body.profile_id || 'default-trust-project-v0.1',
      profile_hash: profileHash,
      overall_status: flags.some((flag) => flag.severity === 'high') ? 'fail' : flags.length > 0 ? 'flagged' : 'pass',
      indicator_results: indicatorResults,
      total_flags: flags.length,
      total_acknowledged: flags.filter((flag) => flag.status === 'acknowledged').length,
      all_flags_resolved: flags.every((flag) => flag.status !== 'open'),
    },
  };
}

async function startServer() {
  const fastify = Fastify({
    logger: {
      level: 'info'
    }
  });

  const schemaSetup = assertSchemaSetup();
  fastify.log.info(`📚 OriginVault schemas loaded from ${schemaSetup.communityPath}`);

  // Register multipart for file uploads
  await fastify.register(multipart, {
    limits: {
      fileSize: 100 * 1024 * 1024 // 100MB max
    }
  });

  // Check if certificates are available
  if (!existsSync(CERT_PATH) || !existsSync(KEY_PATH)) {
    fastify.log.error('❌ Example certificates not found');
    fastify.log.error('   Expected: examples/certificate.pem and examples/private_key.pk8.pem');
    fastify.log.error('   Run: npm run conformance:provision-cert to get certificates');
    process.exit(1);
  }

  // Initialize C2PA signer with Vault or encrypted keys
  fastify.log.info('🔐 Initializing C2PA signer...');
  
  let signer;
  
  // Check if Vault is configured (production/Level 1 compliant)
  if (process.env.VAULT_ADDR && process.env.VAULT_TOKEN) {
    fastify.log.info('   Using HashiCorp Vault (Level 1 compliant)');
    const { VaultConfigManager } = await import('./packages/ove-hashicorp-vault/dist/index.js');
    
    const vault = new VaultConfigManager({
      vaultAddr: process.env.VAULT_ADDR,
      vaultToken: process.env.VAULT_TOKEN
    });
    
    await vault.initialize();
    
    signer = await C2paSigner.create({
      vaultKeyId: process.env.VAULT_KEY_ID || 'example-cert',
      vaultManager: vault,
      algorithm: 'es256'
    });
    
    fastify.log.info('✅ Using Vault keys (Level 1 compliant)');
  }
  // Fallback: Use encrypted file (Level 1 compliant)
  else if (existsSync('./examples/private_key.encrypted.json') && process.env.C2PA_KEY_PASSWORD) {
    fastify.log.info('   Using encrypted key file (Level 1 compliant)');
    
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      encryptedKeyPath: './examples/private_key.encrypted.json',
      algorithm: 'es256'
    });
    
    fastify.log.info('✅ Using encrypted key file (Level 1 compliant)');
  }
  // Development fallback: Use plain PEM files (NOT Level 1 compliant)
  else if (existsSync(KEY_PATH)) {
    fastify.log.warn('⚠️  Using plain PEM key (NOT Level 1 compliant - for development only)');
    
    signer = await C2paSigner.create({
      certificatePath: CERT_PATH,
      privateKeyPath: KEY_PATH,
      algorithm: 'es256',
      allowPlaintextKeys: true  // Enable for development/testing
    });
    
    fastify.log.warn('⚠️  For production, use Vault or encrypted keys');
  }
  // Error: No key source
  else {
    throw new Error(
      'No key source found. Options:\n' +
      '1. Set VAULT_ADDR and VAULT_TOKEN to use Vault (Level 1 compliant)\n' +
      '2. Set C2PA_KEY_PASSWORD and ensure examples/private_key.encrypted.json exists (Level 1 compliant)\n' +
      '3. Ensure examples/private_key.pk8.pem exists (development only)\n' +
      '\nC2PA Level 1 requires encrypted keys (O.2 requirement)'
    );
  }

  const reader = new C2paReader();

  fastify.log.info('✅ C2PA signer initialized');

  // Health check
  fastify.get('/health', async () => {
    return {
      status: 'ok',
      service: 'ove-c2pa-minimal',
      version: '1.0.0',
      c2pa: {
        library: '@contentauth/c2pa-node',
        version: '0.5.0'
      }
    };
  });

  // Sign endpoint
  fastify.post('/v1/sign', async (request, reply) => {
    const data = await request.file();
    
    if (!data) {
      return reply.status(400).send({
        error: 'No file provided',
        message: 'Please upload a file using multipart/form-data'
      });
    }

    const buffer = await data.toBuffer();
    const mimeType = data.mimetype;

    fastify.log.info(`📝 Signing ${data.filename} (${buffer.length} bytes, ${mimeType})`);

    try {
      // Check format support
      const { getFormatSupport } = await import('./packages/ove-c2pa/dist/format-support.js');
      const formatSupport = getFormatSupport(mimeType);
      
      if (!formatSupport.librarySupported) {
        return reply.status(400).send({
          error: 'Unsupported format',
          message: `Format ${mimeType} is not supported. Minimal build supports images only.`,
          supported: ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
        });
      }

      // Sign the asset
      const result = await AssetProcessor.signAsset({
        asset: { buffer, mimeType },
        signer,
        manifestOptions: {
          title: data.filename,
          format: mimeType,
          claimGenerator: 'Open Verifiable Engine',
          vendor: 'open-verifiable'
        }
      });

      fastify.log.info(`✅ Signed successfully (hash: ${result.assetHash.substring(0, 16)}...)`);

      // Return signed asset
      return reply
        .type(mimeType)
        .header('Content-Disposition', `attachment; filename="signed-${data.filename}"`)
        .send(result.signedAsset);
        
    } catch (error) {
      fastify.log.error('❌ Signing failed:', error);
      return reply.status(500).send({
        error: 'Signing failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Validate endpoint
  fastify.post('/v1/validate', async (request, reply) => {
    const data = await request.file();
    
    if (!data) {
      return reply.status(400).send({
        error: 'No file provided'
      });
    }

    const buffer = await data.toBuffer();
    const mimeType = data.mimetype;

    fastify.log.info(`🔍 Validating ${data.filename} (${buffer.length} bytes)`);

    try {
      const result = await reader.read(buffer, mimeType);

      fastify.log.info(`${result.hasManifest ? '✅' : '❌'} Manifest: ${result.hasManifest}`);

      return {
        hasManifest: result.hasManifest,
        valid: result.hasManifest,
        signer: result.signerInfo,
        summary: result.summary
      };
      
    } catch (error) {
      fastify.log.error('❌ Validation failed:', error);
      return reply.status(500).send({
        error: 'Validation failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // OriginVault Phase 1 Endpoints

  // Evaluate endpoint: POST /evaluate
  fastify.post('/evaluate', async (request, reply) => {
    const body = request.body as EvaluatePayload;

    const fileUrl = typeof body?.asset?.file_url === 'string' ? body.asset.file_url : body?.file_url;

    if (!body || !fileUrl) {
      return reply.status(400).send({
        error: 'Missing required field',
        message: 'Request body must include asset.file_url or file_url'
      });
    }

    const profileId = body.profile_id || 'default-trust-project-v0.1';

    fastify.log.info(`📊 Evaluating ${fileUrl} against profile ${profileId}`);

    try {
      // Load Trust Profile and Flag Registry
      const profile = loadTrustProfile(profileId);
      const flagRegistry = loadFlagRegistry();

      // MOCK_MODE: Return deterministic mock evaluation
      if (process.env.MOCK_MODE === 'true') {
        const mockEvaluation = buildMockEvaluation(body, profile as Dict, flagRegistry as { flag_types?: FlagTypeDefinition[] });
        await validateEvaluateResponse(mockEvaluation);

        const safeMockEvaluation = {
          ...mockEvaluation,
          indicators: redactSensitiveIndicatorFields(mockEvaluation.indicators),
        };

        fastify.log.info(`✅ Evaluation complete: ${mockEvaluation.flags.length} flags raised`);
        return safeMockEvaluation;
      }

      // Real evaluation: use extractor sidecar, merge org/editor context, then prefer evaluator sidecar.
      const extractedIndicators = await fetchExtractedIndicators(body);
      const mergedIndicators = mergeExtractedIndicatorSet(extractedIndicators, body);
      const localEvaluation = buildMockEvaluation(
        body,
        profile as Dict,
        flagRegistry as { flag_types?: FlagTypeDefinition[] },
        mergedIndicators
      );

      const sidecarEvaluation = await fetchEvaluatorReport(mergedIndicators, profile as Dict);

      const evaluation = sidecarEvaluation
        ? {
            indicators: mergedIndicators,
            report: sidecarEvaluation.report,
            flags: sidecarEvaluation.flags ?? [],
          }
        : localEvaluation;

      await validateEvaluateResponse(evaluation);

      // GPS coordinates are internal-only and must not appear in API responses.
      const safeEvaluation = {
        ...evaluation,
        indicators: redactSensitiveIndicatorFields(evaluation.indicators),
      };

      fastify.log.info(
        `✅ Evaluation complete via ${sidecarEvaluation ? 'extractor + evaluator sidecars' : 'extractor sidecar + local evaluator fallback'}: ${evaluation.flags.length} flags raised`
      );
      return safeEvaluation;

    } catch (error) {
      fastify.log.error('❌ Evaluation failed:', error);
      return reply.status(500).send({
        error: 'Evaluation failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Sign-and-publish endpoint: POST /sign-and-publish
  fastify.post('/sign-and-publish', async (request, reply) => {
    const body = request.body as any;

    if (!body || !body.post_id) {
      return reply.status(400).send({
        error: 'Missing required field',
        message: 'Request body must include post_id'
      });
    }

    const postId = body.post_id;
    const flags = Array.isArray(body.flags) ? body.flags : [];
    const evaluation = body.evaluation || {};
    const orgValues = body.org_values || {};

    fastify.log.info(`📝 Publishing post ${postId} with ${flags.length} flag(s)`);

    try {
      // MOCK_MODE: Return deterministic mock receipt VC
      if (process.env.MOCK_MODE === 'true') {
        const mockReceipt = {
          '@context': [
            'https://www.w3.org/ns/credentials/v2',
            'https://originvault.org/schemas/receipt/v0.1'
          ],
          type: ['VerifiableCredential', 'EvidenceReliabilityReceipt'],
          issuer: 'did:cheqd:mainnet:mock-issuer (MOCK_MODE)',
          issuanceDate: new Date().toISOString(),
          credentialSubject: {
            asset_ref: {
              file_hash: sha256(`post:${postId}`),
              file_type: 'image/jpeg',
              c2pa_manifest_hash: null
            },
            evaluation: {
              profile_id: 'default-trust-project-v0.1',
              profile_hash: evaluation.profile_hash || sha256(JSON.stringify(evaluation)),
              overall_status: evaluation.overall_status || 'flagged',
              indicator_results: Array.isArray(evaluation.indicator_results)
                ? evaluation.indicator_results.map((result: any) => ({
                    indicator_id: result.indicator_id,
                    status: result.status,
                    flags: flags
                      .filter((flag: any) => flag.indicator_id === result.indicator_id)
                      .map((flag: any) => ({
                        type: flag.flag_type_id,
                        severity: flag.severity,
                        status: flag.status || (flag.acknowledged ? 'acknowledged' : 'open'),
                        acknowledged: Boolean(flag.acknowledged),
                        acknowledged_by: flag.acknowledged_by || null,
                        acknowledged_at: flag.acknowledged_at || null,
                        resolved_by: flag.resolved_by || null,
                        resolved_at: flag.resolved_at || null,
                        resolved_via: flag.resolved_via || null,
                      })),
                  }))
                : [],
              total_flags: flags.length,
              total_acknowledged: flags.filter((f: any) => f.acknowledged || f.status === 'acknowledged').length
            },
            organization: {
              name: orgValues.organization_name || 'Demo Newsroom',
              org_did: null
            }
          },
          proof: {
            type: 'mock',
            created: new Date().toISOString(),
            verificationMethod: 'mock',
            proofPurpose: 'assertionMethod',
            proofValue: 'mock-proof-value'
          }
        };

        await validateReceiptResponse(mockReceipt);
        fastify.log.info(`✅ Receipt generated (mock mode)`);
        return { receipt_vc: mockReceipt, manifest_status: 'signed' };
      }

      // Real mode: until asset signing inputs are passed through, return a validated receipt with pending signing state.
      const receipt = {
        '@context': [
          'https://www.w3.org/ns/credentials/v2',
          'https://originvault.org/schemas/receipt/v0.1'
        ],
        type: ['VerifiableCredential', 'EvidenceReliabilityReceipt'],
        issuer: 'did:cheqd:mainnet:pending-issuer',
        issuanceDate: new Date().toISOString(),
        credentialSubject: {
          asset_ref: {
            file_hash: sha256(`post:${postId}`),
            file_type: 'image/jpeg',
            c2pa_manifest_hash: null
          },
          evaluation: {
            profile_id: evaluation.profile_id || 'default-trust-project-v0.1',
            profile_hash: evaluation.profile_hash || sha256(JSON.stringify(evaluation)),
            overall_status: evaluation.overall_status || 'flagged',
            indicator_results: Array.isArray(evaluation.indicator_results)
              ? evaluation.indicator_results.map((result: any) => ({
                  indicator_id: result.indicator_id,
                  status: result.status,
                  flags: flags
                    .filter((flag: any) => flag.indicator_id === result.indicator_id)
                    .map((flag: any) => ({
                      type: flag.flag_type_id,
                      severity: flag.severity,
                      status: flag.status || (flag.acknowledged ? 'acknowledged' : 'open'),
                      acknowledged: Boolean(flag.acknowledged),
                      acknowledged_by: flag.acknowledged_by || null,
                      acknowledged_at: flag.acknowledged_at || null,
                      resolved_by: flag.resolved_by || null,
                      resolved_at: flag.resolved_at || null,
                      resolved_via: flag.resolved_via || null,
                    })),
                }))
              : [],
            total_flags: flags.length,
            total_acknowledged: flags.filter((f: any) => f.acknowledged || f.status === 'acknowledged').length
          },
          organization: {
            name: orgValues.organization_name || 'Demo Newsroom',
            org_did: null
          }
        },
        proof: {
          type: 'mock',
          created: new Date().toISOString(),
          verificationMethod: 'mock',
          proofPurpose: 'assertionMethod',
          proofValue: 'pending-signature'
        }
      };

      await validateReceiptResponse(receipt);
      return { receipt_vc: receipt, manifest_status: 'pending' };

    } catch (error) {
      fastify.log.error('❌ Sign-and-publish failed:', error);
      return reply.status(500).send({
        error: 'Sign-and-publish failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  });

  // Start server
  try {
    await fastify.listen({ port: PORT, host: HOST });
    console.log('');
    console.log('🚀 C2PA + OriginVault Server Running');
    console.log('====================================');
    console.log(`📍 URL: http://localhost:${PORT}`);
    console.log(`📋 Health: http://localhost:${PORT}/health`);
    console.log('');
    console.log('📤 Sign (C2PA): POST /v1/sign');
    console.log('   curl -F "file=@image.png" http://localhost:3000/v1/sign -o signed-image.png');
    console.log('');
    console.log('🔍 Validate (C2PA): POST /v1/validate');
    console.log('   curl -F "file=@signed-image.png" http://localhost:3000/v1/validate');
    console.log('');
    console.log('📊 Evaluate (OriginVault): POST /evaluate');
    console.log('   curl -X POST http://localhost:3000/evaluate -H "Content-Type: application/json" -d \'{"file_url":"file.png"}\'');
    console.log('');
    console.log('📝 Sign-and-Publish (OriginVault): POST /sign-and-publish');
    console.log('   curl -X POST http://localhost:3000/sign-and-publish -H "Content-Type: application/json" -d \'{"post_id":1}\'');
    console.log('');
    console.log(`🔐 Using certificates: examples/certificate.pem`);
    console.log(`📋 MOCK_MODE: ${process.env.MOCK_MODE || 'false'}`);
    console.log('');
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    fastify.log.error(err);
    process.exit(1);
  }
}

// Handle shutdown gracefully
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down gracefully...');
  process.exit(0);
});

startServer();

