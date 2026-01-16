/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Package Command
 * 
 * Packages all C2PA conformance submission materials into a single zip file
 */

import chalk from 'chalk';
import ora from 'ora';

export async function packageCommand(options: { output: string }) {
  console.log(chalk.bold.cyan('\n📦 Packaging C2PA Conformance Submission\n'));
  
  const spinner = ora('Collecting materials...').start();
  
  try {
    const { readFile, writeFile, mkdir } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const { existsSync } = await import('node:fs');
    
    // Check required files exist
    const requiredDocs = [
      'docs/SECURITY_ARCHITECTURE.md',
      'docs/PRODUCT_DESCRIPTION.md',
      'docs/TOE_DESCRIPTION.md',
      'docs/FUNCTIONAL_SPECIFICATION.md'
    ];
    
    const missing = requiredDocs.filter(doc => !existsSync(doc));
    
    if (missing.length > 0) {
      spinner.fail(chalk.red('Missing required documents'));
      console.log(chalk.yellow('\nMissing files:'));
      missing.forEach(file => console.log(chalk.gray(`  - ${file}`)));
      console.log(chalk.gray('\nRun: npm run ove generate-docs first\n'));
      process.exit(1);
    }
    
    spinner.text = 'Creating submission package...';
    
    // Create submission directory
    const submissionDir = 'c2pa-submission';
    await mkdir(submissionDir, { recursive: true });
    await mkdir(`${submissionDir}/evidence`, { recursive: true });
    await mkdir(`${submissionDir}/demonstration-assets`, { recursive: true });
    
    // Copy documentation
    spinner.text = 'Copying documentation...';
    for (const doc of requiredDocs) {
      const filename = doc.split('/').pop();
      const content = await readFile(doc, 'utf8');
      await writeFile(`${submissionDir}/${filename}`, content);
    }
    
    // Copy evidence files
    spinner.text = 'Collecting evidence...';
    const evidenceFiles = [
      '.github/workflows/c2pa-security.yml',
      'packages/ove-c2pa/src/security/key-storage.ts',
      'packages/ove-c2pa/src/security/vault-storage.ts',
      'docker-compose.yml',
      'Dockerfile',
      'Caddyfile'
    ];
    
    for (const file of evidenceFiles) {
      if (existsSync(file)) {
        const content = await readFile(file, 'utf8');
        const filename = file.split('/').pop();
        await writeFile(`${submissionDir}/evidence/${filename}`, content);
      }
    }
    
    // Copy demonstration assets (if any)
    const demoAssets = [
      'examples/verified-cred-not-watermarked.png',
      'examples/cred-chain-2-valid-1watermarked-1st-ai-generated.png'
    ];
    
    for (const asset of demoAssets) {
      if (existsSync(asset)) {
        const { copyFile } = await import('node:fs/promises');
        const filename = asset.split('/').pop();
        await copyFile(asset, `${submissionDir}/demonstration-assets/${filename}`);
      }
    }
    
    // Create README for submission
    const readme = `# C2PA Conformance Submission

**Product**: ${await getProductName()}
**Date**: ${new Date().toISOString().split('T')[0]}

## Contents

1. SECURITY_ARCHITECTURE.md - Complete Appendix C
2. PRODUCT_DESCRIPTION.md - Product overview
3. TOE_DESCRIPTION.md - Target of Evaluation
4. FUNCTIONAL_SPECIFICATION.md - Functional capabilities

## Evidence

- evidence/ - Code references and configuration files
- demonstration-assets/ - Example signed images

## Submission Instructions

1. Review all documents for completeness
2. Upload to C2PA conformance portal
3. Complete Expression of Interest form
4. Await review from C2PA team

## Contact

Organization: [Your organization]
Email: [Your email]
Website: [Your website]
`;
    
    await writeFile(`${submissionDir}/README.txt`, readme);
    
    spinner.succeed(chalk.green('Submission package created!'));
    console.log(chalk.gray(`\n   Output: ${submissionDir}/`));
    console.log(chalk.gray(`   Files: ${requiredDocs.length} docs + evidence + assets\n`));
    console.log(chalk.cyan('📝 Next steps:'));
    console.log(chalk.gray('   1. Review all documents in c2pa-submission/'));
    console.log(chalk.gray('   2. Complete any <!-- MANUAL --> sections'));
    console.log(chalk.gray('   3. Submit to https://c2pa.org/conformance\n'));
    
  } catch (error) {
    spinner.fail(chalk.red('Packaging failed'));
    console.error(chalk.red('\nError:'), (error as Error).message);
    process.exit(1);
  }
}

async function getProductName(): Promise<string> {
  try {
    const { readFile } = await import('node:fs/promises');
    const config = JSON.parse(await readFile('.ove-conformance.json', 'utf8'));
    return config.product.name;
  } catch {
    return 'Open Verifiable Engine';
  }
}
