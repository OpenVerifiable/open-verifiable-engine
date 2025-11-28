/**
 * Python and c2pie setup for PDF signing
 * Guides users through installing Python dependencies as part of ove init
 */

import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';
import inquirer from 'inquirer';
import chalk from 'chalk';

const C2PA_PACKAGE_PATH = 'packages/ove-c2pa';
const VENV_PATH = '.venv';
const VENV_PYTHON_REL = '.venv/bin/python3';

interface PythonCheckResult {
  pythonAvailable: boolean;
  pythonPath: string;
  c2pieInstalled: boolean;
  venvExists: boolean;
  error?: string;
}

/**
 * Checks Python availability and c2pie installation
 */
async function checkPythonStatus(engineRoot: string): Promise<PythonCheckResult> {
  const c2paDir = join(engineRoot, C2PA_PACKAGE_PATH);
  const venvPython = join(c2paDir, VENV_PYTHON_REL);
  const venvExists = existsSync(venvPython);

  const result: PythonCheckResult = {
    pythonAvailable: false,
    pythonPath: venvExists ? venvPython : 'python3',
    c2pieInstalled: false,
    venvExists,
  };

  // Check if Python is available (either venv or system)
  const pythonPath = venvExists ? venvPython : 'python3';
  const pythonAvailable = await new Promise<boolean>((resolve) => {
    const python = spawn(pythonPath, ['--version']);
    python.on('close', (code) => resolve(code === 0));
    python.on('error', () => resolve(false));
  });

  result.pythonAvailable = pythonAvailable;

  if (!pythonAvailable) {
    result.error = 'Python 3 is not available';
    return result;
  }

  // Check if c2pie is installed
  const c2pieInstalled = await new Promise<boolean>((resolve) => {
    const python = spawn(pythonPath, ['-c', 'import c2pie']);
    python.on('close', (code) => resolve(code === 0));
    python.on('error', () => resolve(false));
  });

  result.c2pieInstalled = c2pieInstalled;
  return result;
}

/**
 * Creates a virtual environment in the c2pa package
 */
async function createVenv(engineRoot: string): Promise<boolean> {
  const c2paDir = join(engineRoot, C2PA_PACKAGE_PATH);
  const venvPath = join(c2paDir, VENV_PATH);

  console.log(chalk.cyan('  Creating Python virtual environment...'));

  return new Promise((resolve) => {
    const proc = spawn('python3', ['-m', 'venv', venvPath], {
      stdio: 'inherit',
    });

    proc.on('close', (code) => {
      resolve(code === 0);
    });

    proc.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Installs c2pie in the virtual environment
 */
async function installC2pie(engineRoot: string): Promise<boolean> {
  const c2paDir = join(engineRoot, C2PA_PACKAGE_PATH);
  const venvPython = join(c2paDir, VENV_PYTHON_REL);
  const requirementsFile = join(c2paDir, 'python', 'requirements.txt');

  console.log(chalk.cyan('  Installing c2pie...'));

  return new Promise((resolve) => {
    const proc = spawn(venvPython, ['-m', 'pip', 'install', '-r', requirementsFile], {
      stdio: 'inherit',
    });

    proc.on('close', (code) => {
      resolve(code === 0);
    });

    proc.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Guides user through Python setup for PDF signing
 */
export async function setupPythonDependencies(
  engineRoot: string,
  options: { skipPrompts?: boolean } = {}
): Promise<void> {
  console.log('');
  console.log(chalk.bold.cyan('═══════════════════════════════════════════════════════'));
  console.log(chalk.bold.cyan('  PDF Signing Setup (Optional)'));
  console.log(chalk.bold.cyan('═══════════════════════════════════════════════════════'));
  console.log('');
  console.log(chalk.gray('   PDF signing requires:'));
  console.log(chalk.gray('   1. Python 3 and c2pie library (this script installs it)'));
  console.log(chalk.gray('   2. RSA-PSS signing keys from C2PA Tool API'));
  console.log(chalk.gray('      Get them at: https://api.c2patool.io/'));
  console.log('');

  // Check current status
  const status = await checkPythonStatus(engineRoot);

  // If c2pie is already installed, we're done
  if (status.c2pieInstalled) {
    console.log(chalk.green('✅ PDF signing is already configured!'));
    console.log(chalk.gray(`   Using Python at: ${status.pythonPath}`));
    console.log('');
    return;
  }

  // If Python is not available, show instructions
  if (!status.pythonAvailable) {
    console.log(chalk.yellow('⚠️  Python 3 is not available on this system.'));
    console.log('');
    console.log(chalk.gray('   PDF signing requires Python 3.'));
    console.log(chalk.gray('   You can install it later to enable PDF signing.'));
    console.log('');
    console.log(chalk.gray('   To install Python 3:'));
    console.log(chalk.gray('   - Ubuntu/Debian: sudo apt install python3 python3-venv'));
    console.log(chalk.gray('   - macOS: brew install python3'));
    console.log(chalk.gray('   - Windows: Download from python.org'));
    console.log('');
    
    if (!options.skipPrompts) {
      const { continueWithout } = await inquirer.prompt([{
        type: 'confirm',
        name: 'continueWithout',
        message: 'Continue without PDF signing?',
        default: true,
      }]);

      if (!continueWithout) {
        throw new Error('Setup cancelled by user');
      }
    }
    
    console.log(chalk.gray('   Continuing without PDF signing. You can set it up later.'));
    console.log('');
    return;
  }

  // Python is available but c2pie is not installed
  console.log(chalk.yellow('⚠️  c2pie Python library is not installed.'));
  console.log('');
  console.log(chalk.gray('   c2pie enables PDF signing with C2PA manifests.'));
  console.log(chalk.gray('   Without it, you can still sign images, videos, and audio files.'));
  console.log('');

  if (options.skipPrompts) {
    console.log(chalk.gray('   Skipping c2pie installation (--skip-prompts).'));
    console.log(chalk.gray('   Run "ove setup-python" later to install it.'));
    console.log('');
    return;
  }

  const { installC2pie: shouldInstall } = await inquirer.prompt([{
    type: 'confirm',
    name: 'installC2pie',
    message: 'Install c2pie for PDF signing?',
    default: true,
  }]);

  if (!shouldInstall) {
    console.log(chalk.gray('   Skipping c2pie installation.'));
    console.log(chalk.gray('   You can install it later with: ove setup-python'));
    console.log('');
    return;
  }

  console.log('');
  console.log(chalk.cyan('📦 Setting up PDF signing...'));
  console.log('');

  // Create venv if it doesn't exist
  if (!status.venvExists) {
    const venvCreated = await createVenv(engineRoot);
    if (!venvCreated) {
      console.log('');
      console.log(chalk.red('❌ Failed to create virtual environment.'));
      console.log('');
      console.log(chalk.gray('   You can create it manually:'));
      console.log(chalk.gray(`   cd ${C2PA_PACKAGE_PATH}`));
      console.log(chalk.gray('   python3 -m venv .venv'));
      console.log(chalk.gray('   .venv/bin/pip install c2pie'));
      console.log('');
      return;
    }
    console.log(chalk.green('  ✅ Virtual environment created'));
  }

  // Install c2pie
  const installed = await installC2pie(engineRoot);
  
  console.log('');
  if (installed) {
    console.log(chalk.green('✅ c2pie installed successfully!'));
    console.log('');
    console.log(chalk.yellow('📋 Next steps for PDF signing:'));
    console.log('');
    console.log(chalk.gray('   1. Obtain RSA-PSS signing keys from C2PA Tool API:'));
    console.log(chalk.gray('      https://api.c2patool.io/'));
    console.log('');
    console.log(chalk.gray('   2. Save the keys to:'));
    console.log(chalk.gray('      - Private key: packages/ove-c2pa/tests/fixtures/certs/private_key.pk8.pem'));
    console.log(chalk.gray('      - Certificate: packages/ove-c2pa/tests/fixtures/certs/certificate.pem'));
    console.log('');
    console.log(chalk.gray('   3. Restart the server'));
    console.log('');
    console.log(chalk.gray('   Note: c2pie requires RSA-PSS keys (EC keys work for images/videos/audio only)'));
    console.log('');
  } else {
    console.log(chalk.red('❌ Failed to install c2pie.'));
    console.log('');
    console.log(chalk.gray('   You can install it manually:'));
    console.log(chalk.gray(`   cd ${C2PA_PACKAGE_PATH}`));
    console.log(chalk.gray('   .venv/bin/pip install c2pie'));
    console.log('');
  }
}

/**
 * Standalone command to set up Python dependencies
 */
export async function setupPythonCommand(engineRoot: string): Promise<void> {
  console.log('');
  console.log(chalk.bold.cyan('🐍 Python Dependencies Setup'));
  console.log('');

  const status = await checkPythonStatus(engineRoot);

  if (status.c2pieInstalled) {
    console.log(chalk.green('✅ c2pie is already installed!'));
    console.log(chalk.gray(`   Using Python at: ${status.pythonPath}`));
    console.log('');
    return;
  }

  if (!status.pythonAvailable) {
    console.log(chalk.red('❌ Python 3 is not available.'));
    console.log('');
    console.log(chalk.gray('   Please install Python 3:'));
    console.log(chalk.gray('   - Ubuntu/Debian: sudo apt install python3 python3-venv'));
    console.log(chalk.gray('   - macOS: brew install python3'));
    console.log(chalk.gray('   - Windows: Download from python.org'));
    console.log('');
    process.exit(1);
  }

  console.log(chalk.cyan('Setting up c2pie for PDF signing...'));
  console.log('');

  // Create venv if needed
  if (!status.venvExists) {
    const venvCreated = await createVenv(engineRoot);
    if (!venvCreated) {
      console.log(chalk.red('❌ Failed to create virtual environment.'));
      process.exit(1);
    }
    console.log(chalk.green('✅ Virtual environment created'));
  }

  // Install c2pie
  const installed = await installC2pie(engineRoot);
  
  console.log('');
  if (installed) {
    console.log(chalk.green('✅ c2pie installed successfully!'));
    console.log('');
    console.log(chalk.yellow('📋 To complete PDF signing setup:'));
    console.log('');
    console.log(chalk.gray('   1. Get RSA-PSS keys from https://api.c2patool.io/'));
    console.log(chalk.gray('   2. Save to packages/ove-c2pa/tests/fixtures/certs/'));
    console.log(chalk.gray('   3. Restart the server'));
    console.log('');
    console.log(chalk.gray('   Note: PDF signing requires RSA-PSS keys (EC keys are not supported)'));
    console.log('');
  } else {
    console.log(chalk.red('❌ Failed to install c2pie.'));
    console.log('');
    console.log(chalk.gray('   Try installing manually:'));
    console.log(chalk.gray(`   cd ${C2PA_PACKAGE_PATH}`));
    console.log(chalk.gray('   .venv/bin/pip install c2pie'));
    console.log('');
    process.exit(1);
  }
}

