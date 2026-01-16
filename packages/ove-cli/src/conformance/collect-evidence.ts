/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Evidence Collector
 * 
 * Scans codebase for @conformance annotations and validates evidence files exist.
 * Generates evidence appendix for Security Architecture Document.
 * 
 * @conformance C2PA Evidence Collection Automation
 */

import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { existsSync } from 'node:fs';

export interface ConformanceAnnotation {
  requirement: string;  // e.g., "O.2"
  level?: string;       // e.g., "1" or "2"
  description?: string; // Requirement description
  file: string;         // File path relative to root
  line?: number;        // Line number
}

export interface EvidenceItem {
  requirement: string;
  description: string;
  files: string[];
}

export interface ValidationResult {
  valid: boolean;
  missing: Array<{
    requirement: string;
    file: string;
  }>;
}

/**
 * Find all @conformance annotations in a source file
 */
export async function findConformanceAnnotations(
  content: string,
  filePath: string
): Promise<ConformanceAnnotation[]> {
  const annotations: ConformanceAnnotation[] = [];
  const lines = content.split('\n');
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Look for @conformance tag
    if (line.includes('@conformance')) {
      const requirementMatch = line.match(/@conformance\s+([O]\.\d+)/);
      if (!requirementMatch) continue;
      
      const requirement = requirementMatch[1];
      
      // Look for optional @level and @requirement tags in nearby lines
      let level: string | undefined;
      let description: string | undefined;
      
      // Check next few lines for related tags
      for (let j = i; j < Math.min(i + 10, lines.length); j++) {
        const nextLine = lines[j];
        
        const levelMatch = nextLine.match(/@level\s+(\d+)/);
        if (levelMatch) {
          level = levelMatch[1];
        }
        
        const reqMatch = nextLine.match(/@requirement\s+"([^"]+)"/);
        if (reqMatch) {
          description = reqMatch[1];
        }
        
        // Stop at end of comment block
        if (nextLine.includes('*/')) break;
      }
      
      annotations.push({
        requirement,
        level,
        description,
        file: filePath,
        line: i + 1
      });
    }
  }
  
  return annotations;
}

/**
 * Scan directory recursively for conformance annotations
 */
export async function scanDirectory(
  dirPath: string,
  extensions: string[] = ['.ts', '.tsx', '.js']
): Promise<ConformanceAnnotation[]> {
  const annotations: ConformanceAnnotation[] = [];
  
  async function scan(currentPath: string): Promise<void> {
    const entries = await readdir(currentPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = join(currentPath, entry.name);
      
      if (entry.isDirectory()) {
        // Skip node_modules, dist, etc.
        if (['node_modules', 'dist', '.git', 'coverage'].includes(entry.name)) {
          continue;
        }
        await scan(fullPath);
      } else if (entry.isFile()) {
        // Check if file has target extension
        const hasExtension = extensions.some(ext => entry.name.endsWith(ext));
        if (!hasExtension) continue;
        
        try {
          const content = await readFile(fullPath, 'utf8');
          const fileAnnotations = await findConformanceAnnotations(
            content,
            relative(process.cwd(), fullPath)
          );
          annotations.push(...fileAnnotations);
        } catch (_error) {
          // Skip files we can't read
          console.warn(`⚠️  Could not read ${fullPath}`);
        }
      }
    }
  }
  
  await scan(dirPath);
  return annotations;
}

/**
 * Validate that all evidence files exist
 */
export function validateEvidenceFiles(evidence: EvidenceItem[]): ValidationResult {
  const missing: Array<{ requirement: string; file: string }> = [];
  
  for (const item of evidence) {
    for (const file of item.files) {
      if (!existsSync(file)) {
        missing.push({
          requirement: item.requirement,
          file
        });
      }
    }
  }
  
  return {
    valid: missing.length === 0,
    missing
  };
}

/**
 * Generate markdown evidence section
 */
export function generateEvidenceMarkdown(evidence: EvidenceItem[]): string {
  let markdown = '# Evidence Appendix\n\n';
  markdown += 'Auto-generated evidence references for C2PA conformance submission.\n\n';
  markdown += '---\n\n';
  
  for (const item of evidence) {
    markdown += `## ${item.requirement} - ${item.description}\n\n`;
    markdown += '**Evidence Files**:\n';
    
    for (const file of item.files) {
      markdown += `- \`${file}\`\n`;
    }
    
    markdown += '\n';
  }
  
  return markdown;
}

/**
 * Collect all conformance evidence from codebase
 */
export async function collectEvidence(packagesDir: string): Promise<{
  annotations: ConformanceAnnotation[];
  evidence: EvidenceItem[];
  validation: ValidationResult;
}> {
  // Scan packages directory for annotations
  const annotations = await scanDirectory(packagesDir);
  
  // Group by requirement
  const grouped = new Map<string, ConformanceAnnotation[]>();
  for (const annotation of annotations) {
    const existing = grouped.get(annotation.requirement) || [];
    existing.push(annotation);
    grouped.set(annotation.requirement, existing);
  }
  
  // Build evidence items
  const evidence: EvidenceItem[] = [];
  for (const [requirement, annots] of grouped) {
    const files = [...new Set(annots.map(a => a.file))]; // Unique files
    const description = annots.find(a => a.description)?.description || requirement;
    
    evidence.push({
      requirement,
      description,
      files
    });
  }
  
  // Validate all evidence files exist
  const validation = validateEvidenceFiles(evidence);
  
  return {
    annotations,
    evidence,
    validation
  };
}

