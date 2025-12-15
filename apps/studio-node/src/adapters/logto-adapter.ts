/**
 * Logto Webhook Adapter
 * Transforms Logto PostRegister webhook payload to Studio's expected format
 */

import type { PayloadTransformer } from '@openverifiable/ove-node';
import { z } from 'zod';

/**
 * Logto webhook payload schema
 */
const LogtoWebhookSchema = z.object({
  event: z.string(),
  user: z.object({
    id: z.string(),
    primaryEmail: z.string().email(),
    name: z.string().optional(),
  }).optional(),
  userId: z.string().optional(),
  data: z.object({
    id: z.string(),
    primaryEmail: z.string().email(),
    name: z.string().optional(),
  }).optional(),
});

/**
 * Studio bootstrap payload schema
 */
const StudioBootstrapPayloadSchema = z.object({
  id: z.string(),
  primaryEmail: z.string().email(),
  name: z.string(),
});

export type LogtoWebhook = z.infer<typeof LogtoWebhookSchema>;
export type StudioBootstrapPayload = z.infer<typeof StudioBootstrapPayloadSchema>;

/**
 * Logto to Studio payload transformer
 */
export class LogtoAdapter implements PayloadTransformer {
  name = 'logto';

  validate(input: unknown): boolean {
    try {
      const parsed = LogtoWebhookSchema.parse(input);
      // Must have either user, data, or userId with additional info
      return !!(parsed.user || parsed.data || (parsed.userId && parsed.event));
    } catch {
      return false;
    }
  }

  async transform(input: unknown): Promise<StudioBootstrapPayload> {
    const parsed = LogtoWebhookSchema.parse(input);

    // Extract user data from different possible locations
    let userId: string;
    let primaryEmail: string;
    let name: string;

    if (parsed.data) {
      // Studio format (already transformed)
      userId = parsed.data.id;
      primaryEmail = parsed.data.primaryEmail;
      name = parsed.data.name || parsed.data.primaryEmail;
    } else if (parsed.user) {
      // Logto format (from PostRegister webhook)
      userId = parsed.user.id;
      primaryEmail = parsed.user.primaryEmail;
      name = parsed.user.name || parsed.user.primaryEmail;
    } else if (parsed.userId) {
      // Fallback format
      userId = parsed.userId;
      primaryEmail = ''; // Will need to be provided
      name = '';
    } else {
      throw new Error('Invalid Logto webhook payload: missing user data');
    }

    if (!userId || !primaryEmail) {
      throw new Error('Invalid Logto webhook payload: missing required fields (id, primaryEmail)');
    }

    const transformed: StudioBootstrapPayload = {
      id: userId,
      primaryEmail,
      name: name || primaryEmail,
    };

    // Validate transformed payload
    StudioBootstrapPayloadSchema.parse(transformed);

    return transformed;
  }
}

