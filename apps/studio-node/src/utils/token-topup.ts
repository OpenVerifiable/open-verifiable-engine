/**
 * Token Top-Up Utility
 * Handles checking balances and topping off tokens for users on both testnet and mainnet
 */

import { DirectSecp256k1HdWallet } from '@cosmjs/proto-signing';
import { SigningStargateClient, coins } from '@cosmjs/stargate';
import type { CheqdStudioClient } from '@ove/studio-client';

export interface TokenTopUpConfig {
  studioClient: CheqdStudioClient;
  studioUrl: string;
  enableTopUp?: boolean;
  // Testnet config
  faucetUri?: string;
  testnetRpcUrl?: string;
  testnetMinimumBalance?: number;
  // Mainnet config
  cosmosPayerSeed?: string;
  mainnetRpcUrl?: string;
  mainnetMinimumBalance?: number;
  // Legacy support
  minimumBalance?: number;
}

export interface BalanceCheckResult {
  hasMinimumBalance: boolean;
  currentBalance: string;
  address?: string;
}

/**
 * Check balance for a testnet account
 */
async function checkBalance(address: string, rpcUrl: string): Promise<Array<{ denom: string; amount: string }>> {
  try {
    const response = await fetch(`${rpcUrl}/cosmos/bank/v1beta1/balances/${address}`);
    if (!response.ok) {
      console.warn(`[TokenTopUp] Failed to check balance for ${address}: ${response.status}`);
      return [];
    }
    const data = await response.json();
    return data.balances || [];
  } catch (error) {
    console.error(`[TokenTopUp] Error checking balance:`, error);
    return [];
  }
}

/**
 * Request tokens from faucet
 */
async function requestFaucetTokens(
  address: string,
  name: string,
  email: string,
  faucetUri: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const faucetBody = {
      denom: 'ncheq',
      address: address,
      email,
      name,
      company: 'Requested via Studio Node',
      amount: process.env.FAUCET_AMOUNT || '100000000000000',
      marketing_optin: false,
    };

    console.log(`[TokenTopUp] Requesting tokens from faucet for ${address}`);
    const response = await fetch(faucetUri, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(faucetBody),
    });

    if (response.ok) {
      console.log(`[TokenTopUp] ✅ Successfully requested tokens from faucet`);
      return { success: true };
    } else {
      const errorText = await response.text();
      console.error(`[TokenTopUp] ❌ Faucet request failed: ${response.status} - ${errorText}`);
      return { success: false, error: errorText };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[TokenTopUp] ❌ Error requesting faucet tokens:`, errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Get account info from Studio API
 */
async function getAccountInfo(customerId: string, studioUrl: string, studioClient: CheqdStudioClient): Promise<{ testnet?: string; mainnet?: string } | null> {
  try {
    const headers = await studioClient.getHeaders(customerId);
    const response = await fetch(`${studioUrl}/account`, {
      method: 'GET',
      headers: headers.json,
    });

    if (!response.ok) {
      const text = await response.text();
      console.warn(`[TokenTopUp] Failed to get account info: ${response.status} - ${text}`);
      return null;
    }

    const data = await response.json();
    return {
      testnet: data.paymentAccount?.testnet,
      mainnet: data.paymentAccount?.mainnet,
    };
  } catch (error) {
    console.error(`[TokenTopUp] Error getting account info:`, error);
    return null;
  }
}

/**
 * Transfer tokens from cosmos payer seed to recipient address (mainnet)
 */
async function transferTokensFromPayer(
  recipientAddress: string,
  amount: string, // in ncheq
  cosmosPayerSeed: string,
  rpcUrl: string
): Promise<{ success: boolean; error?: string }> {
  try {
    console.log(`[TokenTopUp] Transferring ${amount} ncheq to ${recipientAddress} via cosmos payer...`);
    
    // Create wallet from mnemonic
    const wallet = await DirectSecp256k1HdWallet.fromMnemonic(cosmosPayerSeed);
    const [account] = await wallet.getAccounts();
    
    // Create signing client
    const client = await SigningStargateClient.connectWithSigner(rpcUrl, wallet);
    
    // Convert amount to coin format
    const transferAmount = coins(amount, 'ncheq');
    
    // Send tokens
    const result = await client.sendTokens(
      account.address,
      recipientAddress,
      transferAmount,
      'auto' // gas estimation
    );
    
    console.log(`[TokenTopUp] ✅ Tokens transferred successfully. Transaction hash: ${result.transactionHash}`);
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[TokenTopUp] ❌ Error transferring tokens:`, errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Check if account has minimum balance and top off if needed
 * Supports both testnet (via faucet) and mainnet (via cosmos payer transfer)
 */
export async function ensureBalance(
  customerId: string,
  customerName: string,
  customerEmail: string,
  network: 'testnet' | 'mainnet',
  config: TokenTopUpConfig
): Promise<BalanceCheckResult> {
  // Check if top-up is enabled
  if (config.enableTopUp !== true) {
    console.log(`[TokenTopUp] Top-up is disabled (ENABLE_ACCOUNT_TOPUP !== 'true')`);
    return { hasMinimumBalance: true, currentBalance: '0' };
  }

  try {
    // Get account info from Studio to get address
    console.log(`[TokenTopUp] Getting account info for customer ${customerId}`);
    const accountInfo = await getAccountInfo(customerId, config.studioUrl, config.studioClient);
    
    if (!accountInfo) {
      console.warn(`[TokenTopUp] Could not retrieve account info for customer ${customerId}`);
      return { hasMinimumBalance: false, currentBalance: '0' };
    }
    
    const address = network === 'testnet' ? accountInfo.testnet : accountInfo.mainnet;
    if (!address) {
      console.warn(`[TokenTopUp] No ${network} address found for customer ${customerId}`);
      return { hasMinimumBalance: false, currentBalance: '0' };
    }

    // Use correct API endpoints for balance checks
    // Note: These are REST APIs, not RPC endpoints (use /cosmos/bank/v1beta1/balances/)
    const rpcUrl = network === 'testnet' 
      ? (config.testnetRpcUrl || process.env.TESTNET_RPC_URL || 'https://api.testnet.cheqd.net')
      : (config.mainnetRpcUrl || process.env.MAINNET_RPC_URL || 'https://api.cheqd.net');
    
    const minimumBalance = network === 'testnet'
      ? (config.testnetMinimumBalance || config.minimumBalance || parseInt(process.env.TESTNET_MINIMUM_BALANCE || '5000', 10))
      : (config.mainnetMinimumBalance || parseInt(process.env.MAINNET_MINIMUM_BALANCE || '5000', 10));
    
    const denomExponent = 9; // ncheq has 9 decimal places

    // Check current balance
    console.log(`[TokenTopUp] Checking ${network} balance for ${address}`);
    const balances = await checkBalance(address, rpcUrl);
    const balance = balances.find((b) => b.denom === 'ncheq');
    const currentBalance = balance?.amount || '0';
    const currentBalanceNumber = parseInt(currentBalance, 10);
    const minimumBalanceNcheq = minimumBalance * Math.pow(10, denomExponent);

    console.log(`[TokenTopUp] Current balance: ${currentBalance} ncheq (${currentBalanceNumber / Math.pow(10, denomExponent)} CHEQ)`);
    console.log(`[TokenTopUp] Minimum required: ${minimumBalanceNcheq} ncheq (${minimumBalance} CHEQ)`);

    if (currentBalanceNumber < minimumBalanceNcheq) {
      const cosmosPayerSeed = config.cosmosPayerSeed || process.env.COSMOS_PAYER_SEED;
      
      // Calculate amount to transfer (send enough to reach minimum + buffer)
      const amountNeeded = minimumBalanceNcheq - currentBalanceNumber;
      const transferAmount = (amountNeeded + (minimumBalanceNcheq * 0.1)).toString(); // Add 10% buffer
      
      // Try cosmos payer first (works for both testnet and mainnet)
      if (cosmosPayerSeed) {
        console.log(`[TokenTopUp] ⚠️ Balance below minimum, transferring tokens from cosmos payer...`);
        
        const transferResult = await transferTokensFromPayer(address, transferAmount, cosmosPayerSeed, rpcUrl);
        
        if (transferResult.success) {
          console.log(`[TokenTopUp] ✅ Tokens transferred successfully, waiting a moment for confirmation...`);
          // Wait a bit for the transaction to be confirmed
          await new Promise((resolve) => setTimeout(resolve, 3000));
          return { hasMinimumBalance: true, currentBalance, address };
        } else {
          console.error(`[TokenTopUp] ❌ Failed to transfer tokens: ${transferResult.error}`);
          // For testnet, fall back to faucet if cosmos payer fails
          if (network === 'testnet') {
            console.log(`[TokenTopUp] Falling back to faucet for testnet...`);
          } else {
            // For mainnet, no fallback - return failure
            return { hasMinimumBalance: false, currentBalance, address };
          }
        }
      }
      
      // Faucet fallback for testnet only (if cosmos payer not configured or failed)
      if (network === 'testnet') {
        console.log(`[TokenTopUp] ⚠️ Balance below minimum, requesting tokens from faucet...`);
        const faucetUri = config.faucetUri || process.env.FAUCET_URI || 'https://faucet-api.cheqd.network/credit';
        const faucetResult = await requestFaucetTokens(address, customerName, customerEmail, faucetUri);
        
        if (faucetResult.success) {
          console.log(`[TokenTopUp] ✅ Tokens requested successfully, waiting a moment for processing...`);
          // Wait a bit for the faucet to process
          await new Promise((resolve) => setTimeout(resolve, 2000));
          return { hasMinimumBalance: true, currentBalance, address };
        } else {
          console.error(`[TokenTopUp] ❌ Failed to request tokens: ${faucetResult.error}`);
          return { hasMinimumBalance: false, currentBalance, address };
        }
      }
      
      // Mainnet without cosmos payer seed
      console.error(`[TokenTopUp] ❌ Cannot fund mainnet: COSMOS_PAYER_SEED not configured`);
      return { hasMinimumBalance: false, currentBalance, address };
    } else {
      console.log(`[TokenTopUp] ✅ Balance is sufficient`);
      return { hasMinimumBalance: true, currentBalance, address };
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error(`[TokenTopUp] ❌ Error ensuring ${network} balance:`, errorMessage);
    return { hasMinimumBalance: false, currentBalance: '0' };
  }
}

/**
 * Legacy function for backward compatibility
 * @deprecated Use ensureBalance() with network parameter instead
 */
export async function ensureTestnetBalance(
  customerId: string,
  customerName: string,
  customerEmail: string,
  config: TokenTopUpConfig
): Promise<BalanceCheckResult> {
  return ensureBalance(customerId, customerName, customerEmail, 'testnet', config);
}

/**
 * Check if an error indicates insufficient balance
 */
export function isInsufficientBalanceError(error: unknown): boolean {
  if (!error) return false;
  
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorString = errorMessage.toLowerCase();
  
  // Common patterns for insufficient balance errors
  const patterns = [
    'insufficient',
    'insufficient funds',
    'insufficient balance',
    'not enough',
    'balance too low',
    'low balance',
  ];
  
  return patterns.some((pattern) => errorString.includes(pattern));
}

