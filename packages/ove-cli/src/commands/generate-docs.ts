/**
 * Generate Documentation Command
 * 
 * Generates C2PA conformance documentation from templates
 */

import chalk from 'chalk';
import ora from 'ora';

export async function generateDocsCommand(options: { config: string; output: string }) {
  console.log(chalk.bold.cyan('\n📝 Generating C2PA Documentation\n'));
  
  const spinner = ora('Loading configuration...').start();
  
  try {
    const { fillTemplateToFile, loadConfig } = await import('../conformance/fill-template.js');
    const { join } = await import('node:path');
    const { mkdir } = await import('node:fs/promises');
    
    spinner.text = 'Loading config...';
    const config = await loadConfig(options.config);
    
    await mkdir(options.output, { recursive: true });
    
    // Generate all documents
    const templates = [
      { template: 'templates/SECURITY_ARCHITECTURE_TEMPLATE.md', output: `${options.output}/SECURITY_ARCHITECTURE.md` },
      { template: 'templates/PRODUCT_DESCRIPTION_TEMPLATE.md', output: `${options.output}/PRODUCT_DESCRIPTION.md` },
      { template: 'templates/TOE_DESCRIPTION_TEMPLATE.md', output: `${options.output}/TOE_DESCRIPTION.md` },
      { template: 'templates/FUNCTIONAL_SPECIFICATION_TEMPLATE.md', output: `${options.output}/FUNCTIONAL_SPECIFICATION.md` }
    ];
    
    for (const { template, output } of templates) {
      spinner.text = `Generating ${output}...`;
      await fillTemplateToFile(template, output, options.config);
    }
    
    spinner.succeed(chalk.green('Documentation generated!'));
    console.log(chalk.gray(`\n   Output: ${options.output}/`));
    console.log(chalk.gray(`   Review and complete <!-- MANUAL --> sections\n`));
  } catch (error) {
    spinner.fail(chalk.red('Documentation generation failed'));
    console.error(chalk.red('\nError:'), (error as Error).message);
    process.exit(1);
  }
}

