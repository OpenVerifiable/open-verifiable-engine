import { execa } from 'execa';
export async function runInit(config, engineRoot, options = {}) {
    try {
        // Set environment variables for the script
        const env = {
            LOGTO_ADMIN_USERNAME: config.adminUsername,
            LOGTO_ADMIN_PASSWORD: config.adminPassword
        };
        // Run the reset-and-provision script
        await execa('bash', ['-c', './scripts/reset-and-provision.sh'], {
            cwd: engineRoot,
            env: { ...process.env, ...env },
            stdio: 'pipe'
        });
        // Update config with initialization info
        const updatedConfig = {
            ...config,
            initialized: true,
            lastReset: new Date().toISOString(),
            spaAppId: 'ov-put-web-app'
        };
        return {
            success: true,
            config: updatedConfig
        };
    }
    catch (error) {
        return {
            success: false,
            config,
            error: error.message || 'Unknown error during initialization'
        };
    }
}
export function validateInitConfig(config) {
    if (!config.adminUsername || config.adminUsername.length === 0) {
        return { valid: false, error: 'Username cannot be empty' };
    }
    if (!config.adminPassword || config.adminPassword.length < 6) {
        return { valid: false, error: 'Password must be at least 6 characters' };
    }
    return { valid: true };
}
