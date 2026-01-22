/**
 * Python and c2pie availability checker
 * Used during engine startup to verify PDF signing dependencies
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PACKAGE_ROOT = join(__dirname, '..');
const VENV_PYTHON_PATH = join(PACKAGE_ROOT, '.venv', 'bin', 'python3');

export interface PythonCheckResult {
  pythonAvailable: boolean;
  c2pieInstalled: boolean;
  pythonPath: string;
  error?: string;
}

/**
 * Resolves the Python path to use, checking for local venv first
 */
function resolvePythonPath(providedPath?: string): string {
  // If a path is explicitly provided, use it
  if (providedPath && providedPath !== 'python3') {
    return providedPath;
  }

  // Check for local venv in the package directory
  if (existsSync(VENV_PYTHON_PATH)) {
    return VENV_PYTHON_PATH;
  }

  // Fall back to system python3
  return providedPath || 'python3';
}

/**
 * Checks if Python 3 is available and c2pie is installed
 * @param pythonPath Path to Python executable (defaults to 'python3', or auto-detects local venv)
 * @returns Promise resolving to check result
 */
export async function checkPythonAndC2pie(
  pythonPath: string = 'python3'
): Promise<PythonCheckResult> {
  // Resolve the actual Python path (may use local venv)
  const resolvedPythonPath = resolvePythonPath(pythonPath);
  const result: PythonCheckResult = {
    pythonAvailable: false,
    c2pieInstalled: false,
    pythonPath: resolvedPythonPath,
  };

  // Check if Python is available
  try {
    const pythonAvailable = await checkPythonAvailable(resolvedPythonPath);
    result.pythonAvailable = pythonAvailable;
    
    if (!pythonAvailable) {
      result.error = `Python 3 is not available at "${resolvedPythonPath}". PDF signing will not be available.`;
      return result;
    }
  } catch (error: unknown) {
    result.error = `Failed to check Python availability: ${error instanceof Error ? error.message : String(error)}`;
    return result;
  }

  // Check if c2pie is installed
  try {
    const c2pieInstalled = await checkC2pieInstalled(resolvedPythonPath);
    result.c2pieInstalled = c2pieInstalled;
    
    if (!c2pieInstalled) {
      result.error = `c2pie Python library is not installed. PDF signing will not be available. Install with: pip install c2pie`;
      return result;
    }
  } catch (error: unknown) {
    result.error = `Failed to check c2pie installation: ${error instanceof Error ? error.message : String(error)}`;
    return result;
  }

  return result;
}

/**
 * Checks if Python is available
 */
function checkPythonAvailable(pythonPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['--version']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Checks if c2pie is installed in Python
 */
function checkC2pieInstalled(pythonPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const python = spawn(pythonPath, ['-c', 'import c2pie']);
    python.on('close', (code) => {
      resolve(code === 0);
    });
    python.on('error', () => {
      resolve(false);
    });
  });
}

