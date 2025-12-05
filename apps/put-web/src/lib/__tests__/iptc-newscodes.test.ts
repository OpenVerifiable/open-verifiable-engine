import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchIPTCConcept, getDigitalSourceTypeInfo, type IPTCConcept } from '../iptc-newscodes';

describe('iptc-newscodes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('fetchIPTCConcept', () => {
    it('should fetch IPTC concept from JSON-LD format', async () => {
      const mockConcept: IPTCConcept = {
        qcode: 'trainedAlgorithmicMedia',
        uri: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
        name: 'Trained Algorithmic Media',
        definition: 'Media created using trained algorithms',
        scheme: 'http://cv.iptc.org/newscodes/digitalsourcetype/',
      };

      const mockJsonLd = [
        {
          '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
          '@type': 'skos:Concept',
          'skos:prefLabel': 'Trained Algorithmic Media',
          'skos:definition': 'Media created using trained algorithms',
          'skos:inScheme': {
            '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/',
          },
        },
      ];

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonLd,
      } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia');

      expect(result).toBeDefined();
      expect(result?.qcode).toBe('trainedAlgorithmicMedia');
      expect(result?.name).toBe('Trained Algorithmic Media');
      expect(global.fetch).toHaveBeenCalledWith(
        'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia.jsonld',
        expect.objectContaining({
          headers: {
            'Accept': 'application/ld+json, application/json',
          },
        })
      );
    });

    it('should handle JSON-LD with @value format', async () => {
      const mockJsonLd = [
        {
          '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
          '@type': 'skos:Concept',
          'skos:prefLabel': {
            '@value': 'Trained Algorithmic Media',
          },
          'skos:definition': {
            '@value': 'Media created using trained algorithms',
          },
          'skos:inScheme': {
            '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/',
          },
        },
      ];

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonLd,
      } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia');

      expect(result).toBeDefined();
      expect(result?.name).toBe('Trained Algorithmic Media');
      expect(result?.definition).toBe('Media created using trained algorithms');
    });

    it('should fallback to HTML parsing when JSON-LD fails', async () => {
      // First call fails (JSON-LD)
      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
        } as Response)
        // Second call succeeds (HTML)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => `
            Concept ID (QCode) = trainedAlgorithmicMedia
            Name(en-GB): Trained Algorithmic Media
            Definition(en-GB): Media created using trained algorithms
          `,
        } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia');

      expect(result).toBeDefined();
      expect(result?.qcode?.trim()).toBe('trainedAlgorithmicMedia');
      expect(result?.name).toBe('Trained Algorithmic Media');
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should return null when concept not found', async () => {
      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response).mockResolvedValueOnce({
        ok: false,
        status: 404,
      } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/nonexistent');

      expect(result).toBeNull();
    });

    it('should handle network errors gracefully', async () => {
      global.fetch = vi.fn().mockRejectedValueOnce(new Error('Network error'));

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/test');

      expect(result).toBeNull();
      expect(consoleWarnSpy).toHaveBeenCalled();

      consoleWarnSpy.mockRestore();
    });

    it('should parse HTML format correctly', async () => {
      const htmlContent = `
        Concept ID (QCode) = compositeWithTrainedAlgorithmicMedia
        Name(en-GB): Composite with Trained Algorithmic Media
        Definition(en-GB): Media that combines trained algorithmic content with other sources
      `;

      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => htmlContent,
        } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia');

      expect(result).toBeDefined();
      expect(result?.qcode?.trim()).toBe('compositeWithTrainedAlgorithmicMedia');
      expect(result?.name).toBe('Composite with Trained Algorithmic Media');
      expect(result?.definition).toBe('Media that combines trained algorithmic content with other sources');
    });

    it('should return null for HTML without name or definition', async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 404,
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          text: async () => '<html><body>No concept data</body></html>',
        } as Response);

      const result = await fetchIPTCConcept('http://cv.iptc.org/newscodes/digitalsourcetype/test');

      expect(result).toBeNull();
    });
  });

  describe('getDigitalSourceTypeInfo', () => {
    it('should return null for undefined input', async () => {
      const result = await getDigitalSourceTypeInfo(undefined);
      expect(result).toBeNull();
    });

    it('should fetch IPTC concept for valid URI string', async () => {
      const mockConcept: IPTCConcept = {
        qcode: 'trainedAlgorithmicMedia',
        uri: 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
        name: 'Trained Algorithmic Media',
        definition: 'Media created using trained algorithms',
        scheme: 'http://cv.iptc.org/newscodes/digitalsourcetype/',
      };

      const mockJsonLd = [
        {
          '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
          '@type': 'skos:Concept',
          'skos:prefLabel': 'Trained Algorithmic Media',
          'skos:definition': 'Media created using trained algorithms',
          'skos:inScheme': {
            '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/',
          },
        },
      ];

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonLd,
      } as Response);

      const result = await getDigitalSourceTypeInfo('http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia');

      expect(result).toBeDefined();
      expect(result?.qcode).toBe('trainedAlgorithmicMedia');
    });

    it('should handle array of source types', async () => {
      const mockJsonLd = [
        {
          '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
          '@type': 'skos:Concept',
          'skos:prefLabel': 'Trained Algorithmic Media',
          'skos:definition': 'Media created using trained algorithms',
          'skos:inScheme': {
            '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/',
          },
        },
      ];

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonLd,
      } as Response);

      const result = await getDigitalSourceTypeInfo([
        'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
        'http://cv.iptc.org/newscodes/digitalsourcetype/other',
      ]);

      expect(result).toBeDefined();
      expect(result?.qcode).toBe('trainedAlgorithmicMedia');
    });

    it('should return null for non-IPTC URIs', async () => {
      const result = await getDigitalSourceTypeInfo('http://example.com/not-iptc');
      expect(result).toBeNull();
    });

    it('should return null for array with no valid IPTC URIs', async () => {
      const result = await getDigitalSourceTypeInfo([
        'http://example.com/not-iptc',
        'https://other.com/also-not-iptc',
      ]);
      expect(result).toBeNull();
    });

    it('should use first valid IPTC URI in array', async () => {
      const mockJsonLd = [
        {
          '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
          '@type': 'skos:Concept',
          'skos:prefLabel': 'Trained Algorithmic Media',
          'skos:definition': 'Media created using trained algorithms',
          'skos:inScheme': {
            '@id': 'http://cv.iptc.org/newscodes/digitalsourcetype/',
          },
        },
      ];

      global.fetch = vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => mockJsonLd,
      } as Response);

      const result = await getDigitalSourceTypeInfo([
        'http://example.com/not-iptc',
        'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia',
        'http://cv.iptc.org/newscodes/digitalsourcetype/other',
      ]);

      expect(result).toBeDefined();
      expect(result?.qcode).toBe('trainedAlgorithmicMedia');
    });
  });
});

