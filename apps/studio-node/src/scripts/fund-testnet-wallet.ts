/**
 * Standalone Testnet Wallet Funding Script
 * 
 * Transfers testnet CHEQ from COSMOS_PAYER_SEED to a target wallet
 * No dependencies on Studio, Logto, or running servers
 * 
 * IMPORTANT: The payer wallet (from COSMOS_PAYER_SEED) must already have testnet CHEQ.
 * If the payer wallet doesn't exist on-chain, fund it first using a faucet or another wallet.
 * 
 * Usage:
 *   tsx src/scripts/fund-testnet-wallet.ts <target-address> <amount-in-cheq>
 *   
 * Example:
 *   COSMOS_PAYER_SEED="your seed here" tsx src/scripts/fund-testnet-wallet.ts cheqd1j4d2wq... 5500
 */

import { DirectSecp256k1HdWallet } from '@cosmjs/proto-signing';
import { SigningStargateClient, coins } from '@cosmjs/stargate';
import * as dotenv from 'dotenv';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// Load .env from open-verifiable-engine root (3 levels up from this script)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootEnvPath = resolve(__dirname, '../../../../.env');

dotenv.config({ path: rootEnvPath });

async function checkBalance(address: string, apiUrl: string): Promise<{ denom: string; amount: string }[]> {
  try {
    const response = await fetch(`${apiUrl}/cosmos/bank/v1beta1/balances/${address}`, {
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });
    if (!response.ok) {
      console.warn(`   ⚠️  Failed to check balance: ${response.status}`);
      return [];
    }
    const data = await response.json();
    return data.balances || [];
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    if (errorMsg.includes('ENOTFOUND') || errorMsg.includes('timeout')) {
      console.warn(`   ⚠️  Network error checking balance (${errorMsg})`);
      console.warn(`   ℹ️  Continuing anyway - will attempt transfer`);
    } else {
      console.error(`   ❌ Error checking balance:`, errorMsg);
    }
    return [];
  }
}

async function fundTestnetWallet(
  targetAddress: string,
  amountCheq: number,
  cosmosPayerSeed: string
): Promise<void> {
  console.log('\n🚀 Testnet Wallet Funding');
  console.log('========================\n');
  
  // Use official Cheqd testnet endpoints
  const testnetRpcUrl = process.env.TESTNET_RPC_URL || 'https://rpc.cheqd.network';
  const testnetApiUrl = process.env.TESTNET_API_URL || 'https://api.cheqd.network';
  const amountNcheq = (amountCheq * 1e9).toString(); // Convert CHEQ to ncheq
  
  console.log(`📍 Configuration:`);
  console.log(`   RPC URL: ${testnetRpcUrl}`);
  console.log(`   API URL: ${testnetApiUrl}`);
  console.log(`   Target: ${targetAddress}`);
  console.log(`   Amount: ${amountCheq} CHEQ (${amountNcheq} ncheq)`);
  console.log('');
  console.log(`💡 Note: If network connectivity fails, you can:`);
  console.log(`   1. Check balances manually at: https://explorer.cheqd.io/`);
  console.log(`   2. Use a different network/VPN`);
  console.log(`   3. Set TESTNET_RPC_URL and TESTNET_API_URL environment variables`);
  console.log('');
  
  // Check target wallet current balance
  console.log('💰 Checking target wallet balance...');
  const targetBalances = await checkBalance(targetAddress, testnetApiUrl);
  const targetBalance = targetBalances.find((b) => b.denom === 'ncheq');
  const targetBalanceNcheq = targetBalance?.amount || '0';
  const targetBalanceCheq = parseFloat(targetBalanceNcheq) / 1e9;
  console.log(`   Current: ${targetBalanceNcheq} ncheq (${targetBalanceCheq} CHEQ)`);
  console.log('');
  
  // Create wallet from cosmos payer seed
  console.log('🔑 Loading cosmos payer wallet...');
  const payerWallet = await DirectSecp256k1HdWallet.fromMnemonic(cosmosPayerSeed, {
    prefix: 'cheqd', // Use cheqd prefix for testnet
  });
  const [payerAccount] = await payerWallet.getAccounts();
  console.log(`   Payer address: ${payerAccount.address}`);
  console.log('');
  
  // Check payer wallet balance
  console.log('💰 Checking payer wallet balance...');
  const payerBalances = await checkBalance(payerAccount.address, testnetApiUrl);
  const payerBalance = payerBalances.find((b) => b.denom === 'ncheq');
  const payerBalanceNcheq = payerBalance?.amount || '0';
  const payerBalanceCheq = parseFloat(payerBalanceNcheq) / 1e9;
  console.log(`   Current: ${payerBalanceNcheq} ncheq (${payerBalanceCheq} CHEQ)`);
  
  if (payerBalanceCheq === 0 && payerBalances.length === 0) {
    console.warn('   ⚠️  Could not verify balance (network issue or wallet is empty)');
    console.warn('   ℹ️  Proceeding with transfer attempt anyway...');
    console.warn('   ℹ️  If transfer fails, check:');
    console.warn('      1. Payer wallet has testnet CHEQ');
    console.warn('      2. Network connectivity to testnet');
    console.warn('      3. Correct COSMOS_PAYER_SEED');
  } else if (payerBalanceCheq < amountCheq) {
    throw new Error(`Insufficient balance in payer wallet. Has ${payerBalanceCheq} CHEQ, needs ${amountCheq} CHEQ`);
  } else {
    console.log('   ✅ Sufficient balance for transfer');
  }
  console.log('');
  
  // Connect to testnet
  console.log('🌐 Connecting to Cheqd testnet...');
  console.log(`   RPC: ${testnetRpcUrl}`);
  try {
    const client = await SigningStargateClient.connectWithSigner(testnetRpcUrl, payerWallet);
    console.log('   ✅ Connected');
    console.log('');
  
    // Transfer tokens
    console.log(`💸 Transferring ${amountCheq} CHEQ to ${targetAddress}...`);
    const transferAmount = coins(amountNcheq, 'ncheq');
    
    // Cheqd requires minimum fee of 1000 CHEQ (1000000000 ncheq)
    // Gas price: 5000 ncheq per gas unit
    // Estimated gas: ~70000 for transfer
    // But minimum fee is 1000 CHEQ regardless
    const minFeeAmount = '1000000000'; // 1000 CHEQ minimum fee
    const gasLimit = '200000'; // Gas limit
    
    console.log(`   Fee: ${minFeeAmount} ncheq (${parseFloat(minFeeAmount) / 1e9} CHEQ)`);
    console.log(`   Gas limit: ${gasLimit}`);
    
    const result = await client.sendTokens(
      payerAccount.address,
      targetAddress,
      transferAmount,
      {
        amount: [{ amount: minFeeAmount, denom: 'ncheq' }],
        gas: gasLimit,
      }
    );
    
    console.log('   ✅ Transfer successful!');
    console.log(`   Transaction hash: ${result.transactionHash}`);
    console.log(`   Gas used: ${result.gasUsed}`);
    console.log('');
  
    // Wait a moment for confirmation
    console.log('⏳ Waiting for confirmation...');
    await new Promise((resolve) => setTimeout(resolve, 3000));
    console.log('');
    
    // Check new balances
    console.log('💰 Final balances:');
    
    const newTargetBalances = await checkBalance(targetAddress, testnetApiUrl);
    const newTargetBalance = newTargetBalances.find((b) => b.denom === 'ncheq');
    const newTargetBalanceNcheq = newTargetBalance?.amount || '0';
    const newTargetBalanceCheq = parseFloat(newTargetBalanceNcheq) / 1e9;
    console.log(`   Target: ${newTargetBalanceNcheq} ncheq (${newTargetBalanceCheq} CHEQ)`);
    
    const newPayerBalances = await checkBalance(payerAccount.address, testnetApiUrl);
    const newPayerBalance = newPayerBalances.find((b) => b.denom === 'ncheq');
    const newPayerBalanceNcheq = newPayerBalance?.amount || '0';
    const newPayerBalanceCheq = parseFloat(newPayerBalanceNcheq) / 1e9;
    console.log(`   Payer: ${newPayerBalanceNcheq} ncheq (${newPayerBalanceCheq} CHEQ)`);
    console.log('');
    
    console.log('✅ Funding complete!');
    console.log('');
    console.log(`🔗 View transaction: https://explorer.cheqd.io/transactions/${result.transactionHash}`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    if (errorMsg.includes('ENOTFOUND') || errorMsg.includes('ECONNREFUSED')) {
      throw new Error(
        `Network connectivity failed. Cannot reach ${testnetRpcUrl}\n` +
        `   Try:\n` +
        `   1. Check internet connection\n` +
        `   2. Use VPN if behind firewall\n` +
        `   3. Set TESTNET_RPC_URL to alternative endpoint\n` +
        `   4. Check if payer wallet has testnet CHEQ: ${payerAccount.address}`
      );
    }
    throw error;
  }
}

// Main execution
const targetAddress = process.argv[2];
const amountCheq = parseFloat(process.argv[3] || '5500');
const cosmosPayerSeed = process.env.COSMOS_PAYER_SEED;

if (!targetAddress) {
  console.error('❌ Error: Target address required');
  console.error('');
  console.error('Usage:');
  console.error('  COSMOS_PAYER_SEED="..." tsx src/scripts/fund-testnet-wallet.ts <address> <amount-cheq>');
  console.error('');
  console.error('Example:');
  console.error('  COSMOS_PAYER_SEED="..." tsx src/scripts/fund-testnet-wallet.ts cheqd1j4d2wq... 5500');
  process.exit(1);
}

if (!cosmosPayerSeed) {
  console.error('❌ Error: COSMOS_PAYER_SEED environment variable required');
  console.error('');
  console.error('Set it in .env or pass it:');
  console.error('  COSMOS_PAYER_SEED="your twelve word seed..." tsx src/scripts/fund-testnet-wallet.ts ...');
  process.exit(1);
}

if (!targetAddress.match(/^cheqd1[a-z0-9]+$/)) {
  console.error(`❌ Error: Invalid Cheqd address: ${targetAddress}`);
  console.error('   Address must start with cheqd1');
  process.exit(1);
}

fundTestnetWallet(targetAddress, amountCheq, cosmosPayerSeed)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('\n❌ Funding failed:', error.message);
    process.exit(1);
  });

