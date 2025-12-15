/**
 * Test Connectivity to Cheqd Testnet
 * Run this first to verify network access
 */

const testnetEndpoints = [
  'https://rpc.testnet.cheqd.net',
  'https://api.testnet.cheqd.net',
  'https://rest.testnet.cheqd.net',
];

async function testEndpoint(url: string): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok || response.status < 500;
  } catch (error) {
    return false;
  }
}

async function main() {
  console.log('🔍 Testing Cheqd Testnet Connectivity\n');
  
  for (const endpoint of testnetEndpoints) {
    const accessible = await testEndpoint(endpoint);
    console.log(`${accessible ? '✅' : '❌'} ${endpoint}`);
  }
  
  console.log('\n💡 If all fail, you may need to:');
  console.log('   1. Check network/firewall settings');
  console.log('   2. Use a VPN if behind corporate firewall');
  console.log('   3. Try from a different network');
}

main().catch(console.error);













