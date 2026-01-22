/**
 * Template Fill Engine
 *
 * Fills documentation templates with values from conformance config.
 * Preserves manual sections and provides 80% automation.
 *
 * @conformance C2PA Documentation Generation
 */
import { readFile, writeFile } from 'node:fs/promises';
/**
 * Load conformance configuration from JSON file
 */
export async function loadConfig(configPath) {
    const content = await readFile(configPath, 'utf8');
    return JSON.parse(content);
}
/**
 * Extract unique placeholders from template
 *
 * Ignores placeholders inside <!-- MANUAL --> comments
 */
export function extractPlaceholders(template) {
    // Remove manual sections first
    const withoutManual = template.replace(/<!--\s*MANUAL:[\s\S]*?-->/g, '');
    // Find all {{PLACEHOLDER}} patterns
    const matches = withoutManual.matchAll(/\{\{([A-Z_]+)\}\}/g);
    // Get unique placeholders
    const placeholders = new Set();
    for (const match of matches) {
        placeholders.add(match[1]);
    }
    return Array.from(placeholders);
}
/**
 * Fill template with values from config
 *
 * Replaces {{PLACEHOLDER}} with values from config.
 * Preserves <!-- MANUAL --> sections.
 * Leaves unfilled placeholders if value not in config.
 */
export async function fillTemplate(templatePath, config) {
    let template = await readFile(templatePath, 'utf8');
    // Build replacement map from config
    const replacements = new Map([
        // Product info
        ['PRODUCT_NAME', config.product.name],
        ['ORGANIZATION', config.product.organization],
        ['VERSION', config.product.version || '1.0'], // Default to 1.0 if not specified
        ['CN', config.product.distinguishedName.cn],
        ['O', config.product.distinguishedName.o],
        ['C', config.product.distinguishedName.c],
        // Optional OU
        ...(config.product.distinguishedName.ou
            ? [['OU', config.product.distinguishedName.ou]]
            : []),
        // Optional description
        ...(config.product.description
            ? [['PRODUCT_DESCRIPTION', config.product.description]]
            : []),
        // Implementation
        ['IMPLEMENTATION_CLASS', config.implementation.class],
        ['TARGET_LEVEL', config.implementation.targetLevel.toString()],
        // Security - nested values with underscore notation
        ['SECURITY_KEY_STORAGE_METHOD', config.security.keyStorage.method],
        ['SECURITY_KEY_STORAGE_ENCRYPTION', config.security.keyStorage.encryption || 'aes-256-gcm'],
        ['SECURITY_KEY_STORAGE_ACCESS_CONTROL', config.security.keyStorage.accessControl || 'process-isolation'],
        // Optional security values
        ...(config.security.certificates?.provider
            ? [['SECURITY_CERTIFICATES_PROVIDER', config.security.certificates.provider]]
            : []),
        ...(config.security.hosting?.provider
            ? [['SECURITY_HOSTING_PROVIDER', config.security.hosting.provider]]
            : []),
        ...(config.security.hosting?.region
            ? [['SECURITY_HOSTING_REGION', config.security.hosting.region]]
            : []),
        // Capabilities (as comma-separated lists)
        ...(config.implementation.capabilities?.generator
            ? [['CAPABILITIES_GENERATOR', config.implementation.capabilities.generator.join(', ')]]
            : []),
        ...(config.implementation.capabilities?.validator
            ? [['CAPABILITIES_VALIDATOR', config.implementation.capabilities.validator.join(', ')]]
            : []),
        // Current date
        ['DATE', new Date().toISOString().split('T')[0]],
    ]);
    // Replace all placeholders
    for (const [placeholder, value] of replacements) {
        const pattern = new RegExp(`\\{\\{${placeholder}\\}\\}`, 'g');
        template = template.replace(pattern, value);
    }
    return template;
}
/**
 * Fill template and save to output file
 */
export async function fillTemplateToFile(templatePath, outputPath, configPath) {
    const config = await loadConfig(configPath);
    const filled = await fillTemplate(templatePath, config);
    await writeFile(outputPath, filled, 'utf8');
}
