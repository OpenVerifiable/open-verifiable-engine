/**
 * IPTC NewsCodes Vocabulary Client
 * 
 * Fetches definitions from IPTC NewsCodes controlled vocabulary
 * Used for C2PA digitalSourceType disclosure
 * 
 * Base URL: http://cv.iptc.org/newscodes/
 */

export interface IPTCConcept {
  qcode: string;
  uri: string;
  name: string;
  definition: string;
  scheme: string;
}

/**
 * Fetch IPTC NewsCodes concept definition
 * @param uri The full URI of the concept (e.g., http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia)
 * @returns Concept definition or null if not found
 */
export async function fetchIPTCConcept(uri: string): Promise<IPTCConcept | null> {
  try {
    // IPTC NewsCodes supports JSON-LD format
    const jsonLdUrl = `${uri}.jsonld`;
    const response = await fetch(jsonLdUrl, {
      headers: {
        'Accept': 'application/ld+json, application/json'
      }
    });

    if (!response.ok) {
      // Fallback: try HTML parsing if JSON-LD not available
      return await fetchIPTCConceptFromHTML(uri);
    }

    const data = await response.json();
    
    // Parse JSON-LD to extract concept information
    if (Array.isArray(data)) {
      const concept = data.find((item: Record<string, unknown>) => item['@type'] === 'skos:Concept');
      if (concept) {
        const prefLabel = concept['skos:prefLabel'] || concept['prefLabel'];
        const definition = concept['skos:definition'] || concept['definition'];
        const qcode = concept['@id']?.split('/').pop() || '';
        
        return {
          qcode,
          uri: concept['@id'] || uri,
          name: typeof prefLabel === 'string' ? prefLabel : prefLabel?.['@value'] || prefLabel?.['en-GB'] || '',
          definition: typeof definition === 'string' ? definition : definition?.['@value'] || definition?.['en-GB'] || '',
          scheme: concept['skos:inScheme']?.['@id'] || ''
        };
      }
    }
    
    return null;
  } catch (error) {
    console.warn('Failed to fetch IPTC concept from JSON-LD, trying HTML fallback:', error);
    return await fetchIPTCConceptFromHTML(uri);
  }
}

/**
 * Fallback: Parse IPTC concept from HTML page
 */
async function fetchIPTCConceptFromHTML(uri: string): Promise<IPTCConcept | null> {
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;
    
    const html = await response.text();
    
    // Simple regex parsing for IPTC HTML format
    // Extract QCode
    const qcodeMatch = html.match(/Concept ID \(QCode\) = ([^,]+)/);
    const qcode = qcodeMatch ? qcodeMatch[1].trim() : '';
    
    // Extract Name
    const nameMatch = html.match(/Name\(en-GB\): ([^\n]+)/);
    const name = nameMatch ? nameMatch[1].trim() : '';
    
    // Extract Definition
    const defMatch = html.match(/Definition\(en-GB\): ([^\n]+)/);
    const definition = defMatch ? defMatch[1].trim() : '';
    
    if (!name && !definition) return null;
    
    return {
      qcode,
      uri,
      name,
      definition,
      scheme: 'http://cv.iptc.org/newscodes/digitalsourcetype/'
    };
  } catch (error) {
    console.warn('Failed to fetch IPTC concept from HTML:', error);
    return null;
  }
}

/**
 * Extract digitalSourceType from C2PA action and fetch IPTC definition
 */
export async function getDigitalSourceTypeInfo(digitalSourceType: string | string[] | undefined): Promise<IPTCConcept | null> {
  if (!digitalSourceType) return null;
  
  // Handle array or string
  const sourceTypes = Array.isArray(digitalSourceType) ? digitalSourceType : [digitalSourceType];
  
  // Find the first valid IPTC URI
  for (const type of sourceTypes) {
    if (typeof type === 'string' && type.startsWith('http://cv.iptc.org/newscodes/')) {
      return await fetchIPTCConcept(type);
    }
  }
  
  return null;
}









