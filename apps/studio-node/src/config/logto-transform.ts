/**
 * Logto to Studio Transform Configuration
 * Uses schema-based transformer from ove-node
 */

import { createSchemaTransformer } from '@openverifiable/ove-node';
import { z } from 'zod';

/**
 * Logto webhook input schema
 * Made flexible to handle various Logto payload formats including test payloads
 */
const LogtoWebhookInputSchema = z.object({
  event: z.string().optional(),
  user: z.object({
    id: z.string(),
    primaryEmail: z.union([z.string().email(), z.string()]).optional(), // Allow non-email strings for test payloads
    name: z.string().nullish(), // Allow null values from Logto
  }).optional(),
  userId: z.string().optional(),
  data: z.object({
    id: z.string(),
    primaryEmail: z.union([z.string().email(), z.string()]).optional(),
    name: z.string().nullish(), // Allow null values from Logto
  }).optional(),
}).passthrough().refine(
  (data) => data.user || data.data || data.userId,
  {
    message: 'At least one of user, data, or userId must be present',
  }
); // Allow extra fields that Logto might send, but require at least one user identifier

/**
 * Studio bootstrap output schema
 */
const StudioBootstrapOutputSchema = z.object({
  id: z.string(),
  primaryEmail: z.string().email(),
  name: z.string(),
});

/**
 * Transform function: Logto webhook → Studio bootstrap payload
 */
function transformLogtoToStudio(input: unknown) {
  const parsed = LogtoWebhookInputSchema.parse(input);
  // Extract user data from different possible locations
  let userId: string;
  let primaryEmail: string;
  let name: string;

  if (parsed.data) {
    // Studio format (already transformed)
    userId = parsed.data.id;
    primaryEmail = parsed.data.primaryEmail || '';
    name = parsed.data.name || parsed.data.primaryEmail || '';
  } else if (parsed.user) {
    // Logto format (from PostRegister webhook)
    userId = parsed.user.id;
    primaryEmail = parsed.user.primaryEmail || '';
    name = parsed.user.name || parsed.user.primaryEmail || '';
  } else if (parsed.userId) {
    // Fallback format - try to extract email from other fields
    userId = parsed.userId;
    // Check if there's email in the payload at top level
    const parsedObj = parsed as Record<string, unknown>;
    primaryEmail = (typeof parsedObj.email === 'string' ? parsedObj.email : '') || (typeof parsedObj.primaryEmail === 'string' ? parsedObj.primaryEmail : '') || '';
    name = (typeof parsedObj.name === 'string' ? parsedObj.name : '') || '';
  } else {
    throw new Error('Invalid Logto webhook payload: missing user data');
  }

  if (!userId) {
    throw new Error('Invalid Logto webhook payload: missing required field (id or userId)');
  }

  // Require primaryEmail - don't generate defaults in production
  // This ensures data quality and prevents silent failures
  if (!primaryEmail) {
    throw new Error('Invalid Logto webhook payload: missing required field (primaryEmail)');
  }

  return {
    id: userId,
    primaryEmail,
    name: name || primaryEmail,
  };
}

/**
 * Logto to Studio transformer
 * Created using schema-based transformer from ove-node
 */
export const logtoToStudioTransformer = createSchemaTransformer({
  name: 'logto',
  inputSchema: LogtoWebhookInputSchema,
  outputSchema: StudioBootstrapOutputSchema,
  transform: transformLogtoToStudio,
});

