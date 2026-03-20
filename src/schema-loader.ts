/**
 * Schema Loader Utility
 * Loads Trust Profile YAML and JSON schemas from credential-schemas repo
 * 
 * Uses CREDENTIAL_SCHEMAS_PATH env var to locate schemas locally.
 * Falls back to relative path if env not set.
 */

import fs from 'fs';
import path from 'path';
import Ajv from 'ajv';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import YAML from 'yaml';

const __dirname = dirname(fileURLToPath(import.meta.url));
const COMMUNITY_SCHEMA_VARIANTS = [
  'community-schemas/OpenVerifiable',
  'community-schemas/openverifiable'
];
const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });
const validatorCache = new Map<string, ReturnType<typeof ajv.compile>>();

/**
 * Resolve schema base path from env or defaults
 */
function getSchemaBasePath() {
  if (process.env.CREDENTIAL_SCHEMAS_PATH) {
    return path.resolve(process.env.CREDENTIAL_SCHEMAS_PATH);
  }
  // Default relative to server entrypoint
  return path.resolve(__dirname, '../../credential-schemas');
}

function getCommunitySchemaPath() {
  const basePath = getSchemaBasePath();

  for (const variant of COMMUNITY_SCHEMA_VARIANTS) {
    const candidate = path.join(basePath, variant);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `OpenVerifiable schema directory not found under ${basePath}. Expected one of: ${COMMUNITY_SCHEMA_VARIANTS.join(', ')}`
  );
}

/**
 * Resolve TrustProfile YAML path.
 */
export function getTrustProfilePath(profileId = 'default-trust-project-v0.1') {
  const communityPath = getCommunitySchemaPath();
  const profilePath = path.join(
    communityPath,
    'profiles',
    `${profileId}.yaml`
  );

  if (!fs.existsSync(profilePath)) {
    throw new Error(`Trust profile not found: ${profilePath}`);
  }

  return profilePath;
}

/**
 * Load TrustProfile YAML
 */
export function loadTrustProfile(profileId = 'default-trust-project-v0.1') {
  const profilePath = getTrustProfilePath(profileId);
  const yamlContent = fs.readFileSync(profilePath, 'utf-8');
  return YAML.parse(yamlContent);
}

/**
 * Load FlagType registry JSON
 */
export function loadFlagRegistry() {
  const communityPath = getCommunitySchemaPath();
  const registryPath = path.join(
    communityPath,
    'registries/flag-types.json'
  );

  if (!fs.existsSync(registryPath)) {
    throw new Error(`Flag registry not found: ${registryPath}`);
  }

  const content = fs.readFileSync(registryPath, 'utf-8');
  return JSON.parse(content);
}

/**
 * Load JSON Schema for validation
 */
export function loadSchema(schemaName: string) {
  const communityPath = getCommunitySchemaPath();
  const schemaPath = path.join(
    communityPath,
    'schemas',
    `${schemaName}.schema.json`
  );

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Schema not found: ${schemaPath}`);
  }

  const content = fs.readFileSync(schemaPath, 'utf-8');
  return JSON.parse(content);
}

function getSchemaValidator(schemaName: string) {
  if (!validatorCache.has(schemaName)) {
    validatorCache.set(schemaName, ajv.compile(loadSchema(schemaName)));
  }

  return validatorCache.get(schemaName)!;
}

/**
 * Validate against schema.
 */
export async function validateAgainstSchema(data: unknown, schemaName: string) {
  try {
    const validator = getSchemaValidator(schemaName);
    const valid = validator(data);

    if (valid) {
      return { valid: true };
    }

    return {
      valid: false,
      error: ajv.errorsText(validator.errors, { separator: '; ' }) || `Schema validation failed for ${schemaName}`
    };
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : 'Unknown validation error'
    };
  }
}

export function assertSchemaSetup() {
  const communityPath = getCommunitySchemaPath();

  loadFlagRegistry();
  loadTrustProfile();

  return {
    basePath: getSchemaBasePath(),
    communityPath
  };
}

export { YAML };
