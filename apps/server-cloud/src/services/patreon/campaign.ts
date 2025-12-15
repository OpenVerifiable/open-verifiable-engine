/**
 * Patreon Campaign Service
 * 
 * Story 2.2: Patreon Campaign + Tier Fetch
 * 
 * Fetches creator's Patreon campaign and tier information.
 * Caches tier data for performance.
 */

import axios, { type AxiosInstance } from 'axios';
import type { DataSource } from 'typeorm';

export interface PatreonTier {
  id: string;
  type: 'tier';
  attributes: {
    title: string;
    description: string;
    amount_cents: number;
    created_at: string;
    edited_at: string | null;
    published: boolean;
    url: string;
    patron_count: number;
    remaining_count: number | null;
    requires_shipping: boolean;
    image_url: string | null;
  };
  relationships?: {
    benefits?: {
      data: Array<{ id: string; type: string }>;
    };
  };
}

export interface PatreonCampaign {
  id: string;
  type: 'campaign';
  attributes: {
    created_at: string;
    currency: string;
    earnings_visibility: string;
    is_charged_immediately: boolean;
    is_monthly: boolean;
    is_nsfw: boolean;
    is_plural: boolean;
    main_video_embed: string | null;
    main_video_url: string | null;
    name: string;
    one_liner: string | null;
    patron_count: number;
    pay_per_name: string;
    pledge_url: string;
    published_at: string | null;
    summary: string | null;
    thanks_embed: string | null;
    thanks_msg: string | null;
    thanks_video_url: string | null;
    url: string;
    vanity: string | null;
  };
  relationships?: {
    tiers?: {
      data: Array<{ id: string; type: string }>;
    };
  };
}

export interface PatreonCampaignResponse {
  data: PatreonCampaign;
  included?: Array<PatreonTier>;
  links?: {
    self?: string;
  };
}

export interface CachedTierInfo {
  tierId: string;
  title: string;
  amountCents: number;
  patronCount: number;
  cachedAt: number;
  expiresAt: number;
}

export class PatreonCampaignService {
  private apiClient: AxiosInstance;
  private tierCache: Map<string, { data: CachedTierInfo[]; expiresAt: number }> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor(
    private db: DataSource,
    private accessToken: string
  ) {
    this.apiClient = axios.create({
      baseURL: 'https://www.patreon.com/api/oauth2/v2',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Fetch creator's campaign information
   * Requires scope: 'my-campaign'
   */
  async getCampaign(): Promise<PatreonCampaign | null> {
    try {
      const response = await this.apiClient.get<PatreonCampaignResponse>('/campaigns', {
        params: {
          'fields[campaign]': [
            'created_at',
            'currency',
            'earnings_visibility',
            'is_charged_immediately',
            'is_monthly',
            'is_nsfw',
            'is_plural',
            'main_video_embed',
            'main_video_url',
            'name',
            'one_liner',
            'patron_count',
            'pay_per_name',
            'pledge_url',
            'published_at',
            'summary',
            'thanks_embed',
            'thanks_msg',
            'thanks_video_url',
            'url',
            'vanity',
          ].join(','),
          'include': 'tiers',
          'fields[tier]': [
            'title',
            'description',
            'amount_cents',
            'created_at',
            'edited_at',
            'published',
            'url',
            'patron_count',
            'remaining_count',
            'requires_shipping',
            'image_url',
          ].join(','),
        },
      });

      return response.data.data;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('Failed to fetch Patreon campaign:', {
          status: error.response?.status,
          data: error.response?.data,
          message: error.message,
        });
      } else {
        console.error('Unexpected error fetching Patreon campaign:', error);
      }
      return null;
    }
  }

  /**
   * Fetch all tiers for a campaign
   * Extracts tier names, benefits, and patron counts
   */
  async getTiers(campaignId: string): Promise<PatreonTier[]> {
    // Check cache first
    const cached = this.tierCache.get(campaignId);
    if (cached && cached.expiresAt > Date.now()) {
      // Return cached data (we'd need to reconstruct full tier objects)
      // For now, we'll still fetch but could optimize later
    }

    try {
      const response = await this.apiClient.get<{ data: PatreonTier[] }>(
        `/campaigns/${campaignId}/tiers`,
        {
          params: {
            'fields[tier]': [
              'title',
              'description',
              'amount_cents',
              'created_at',
              'edited_at',
              'published',
              'url',
              'patron_count',
              'remaining_count',
              'requires_shipping',
              'image_url',
            ].join(','),
            'include': 'benefits',
          },
        }
      );

      const tiers = response.data.data;

      // Cache tier information
      const cachedTiers: CachedTierInfo[] = tiers.map((tier) => ({
        tierId: tier.id,
        title: tier.attributes.title,
        amountCents: tier.attributes.amount_cents,
        patronCount: tier.attributes.patron_count,
        cachedAt: Date.now(),
        expiresAt: Date.now() + this.CACHE_TTL,
      }));

      this.tierCache.set(campaignId, {
        data: cachedTiers,
        expiresAt: Date.now() + this.CACHE_TTL,
      });

      return tiers;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        console.error('Failed to fetch Patreon tiers:', {
          status: error.response?.status,
          data: error.response?.data,
          message: error.message,
        });
      } else {
        console.error('Unexpected error fetching Patreon tiers:', error);
      }
      return [];
    }
  }

  /**
   * Get cached tier information (faster, but may be stale)
   */
  getCachedTiers(campaignId: string): CachedTierInfo[] | null {
    const cached = this.tierCache.get(campaignId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    return null;
  }

  /**
   * Extract tier names and benefits from tier data
   */
  extractTierInfo(tiers: PatreonTier[]): Array<{
    id: string;
    title: string;
    amountCents: number;
    patronCount: number;
    description: string;
  }> {
    return tiers.map((tier) => ({
      id: tier.id,
      title: tier.attributes.title,
      amountCents: tier.attributes.amount_cents,
      patronCount: tier.attributes.patron_count,
      description: tier.attributes.description || '',
    }));
  }
}








