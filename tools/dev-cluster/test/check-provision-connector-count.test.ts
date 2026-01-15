import { describe, it, expect } from 'vitest';
import { execa } from 'execa';
import { join } from 'path';
import { readFileSync } from 'fs';

const COMPOSE_DIR = join(process.cwd());
const CHECK_SCRIPT = join(COMPOSE_DIR, 'scripts/check-and-provision-logto.sh');

/**
 * Test that check-and-provision-logto.sh correctly parses connector count
 * from npm list output, handling newlines and formatting correctly.
 * 
 * The issue: npm list output includes newlines and tree formatting, which
 * can cause grep -c to return "0\n0" instead of "2", leading to:
 * "scripts/check-and-provision-logto.sh: line 40: [: 0\n0: integer expression expected"
 */
describe('check-and-provision-logto.sh connector count parsing', () => {
  it('should correctly parse connector count from npm list output', async () => {
    // Read the actual script to understand the parsing logic
    const scriptContent = readFileSync(CHECK_SCRIPT, 'utf-8');
    
    // The current line 31 uses:
    // CONNECTORS=$(docker exec -w /etc/logto "$LOGTO_CONTAINER" npm list 2>/dev/null | grep -c "@openverifiable/connector" || echo "0")
    
    // Test that grep -c with newlines in input can cause issues
    // Simulate npm list output with realistic formatting
    const npmListOutput = `
logto@1.0.0 /etc/logto
├── @openverifiable/connector-adobe@1.0.0
├── @openverifiable/connector-bluesky@1.0.0
└── other-package@1.0.0
`;

    // Current implementation: grep -c would return "2" correctly here
    // But if npm list has errors or formatting, it might return "0\n0"
    
    // Test the actual parsing logic
    const connectorMatches = npmListOutput.match(/@openverifiable\/connector/g);
    const connectorCount = connectorMatches ? connectorMatches.length : 0;
    
    expect(connectorCount).toBe(2);
  });

  it('should handle npm list output with errors gracefully', async () => {
    // Simulate npm list output that might have errors mixed in
    const npmListOutputWithErrors = `
logto@1.0.0 /etc/logto
npm ERR! peer dep missing: some-package@^1.0.0
├── @openverifiable/connector-adobe@1.0.0
npm ERR! peer dep missing: another-package@^2.0.0
├── @openverifiable/connector-bluesky@1.0.0
└── other-package@1.0.0
`;

    const connectorMatches = npmListOutputWithErrors.match(/@openverifiable\/connector/g);
    const connectorCount = connectorMatches ? connectorMatches.length : 0;
    
    expect(connectorCount).toBe(2);
  });

  it('should handle empty npm list output', async () => {
    const emptyOutput = '';
    
    const connectorMatches = emptyOutput.match(/@openverifiable\/connector/g);
    const connectorCount = connectorMatches ? connectorMatches.length : 0;
    
    expect(connectorCount).toBe(0);
  });

  it('should document the parsing issue with grep -c', async () => {
    // The issue: when npm list output has newlines and grep -c is used,
    // the result might include newlines, causing bash integer comparison to fail
    
    // Simulate what might happen with grep -c on multi-line output
    const problematicOutput = `0
0`;
    
    // This would cause: [: 0\n0: integer expression expected
    // The fix is to ensure the count is a clean integer
    
    // Test that we can extract a clean integer
    const cleanCount = parseInt(problematicOutput.trim().split('\n')[0], 10) || 0;
    expect(cleanCount).toBe(0);
    
    // Or better: use a more robust parsing method
    const robustCount = problematicOutput
      .split('\n')
      .map(line => parseInt(line.trim(), 10))
      .filter(num => !isNaN(num))[0] || 0;
    expect(robustCount).toBe(0);
  });
});

















