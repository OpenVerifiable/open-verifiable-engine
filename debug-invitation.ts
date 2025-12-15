
import { Agent, ConnectionsModule, OutOfBandModule, HttpOutboundTransport, WsOutboundTransport } from '@credo-ts/core';
import { agentDependencies } from '@credo-ts/node';
import { AskarModule } from '@credo-ts/askar';
import { ariesAskar } from '@hyperledger/aries-askar-nodejs';
import { registerAriesAskar } from '@hyperledger/aries-askar-shared';

registerAriesAskar({ askar: ariesAskar });

async function generateInvitation() {
  console.log('Initializing agent...');
  
  const agent = new Agent({
    config: {
      label: 'OVE-Debug-Agent',
      walletConfig: {
        id: 'debug-wallet-' + Date.now(),
        key: 'debug-key',
      },
      endpoints: ['http://localhost:3000/api/v1/didcomm/message'],
    },
    modules: {
      askar: new AskarModule({ ariesAskar }),
      connections: new ConnectionsModule({ autoAcceptConnections: true }),
      outOfBand: new OutOfBandModule(),
    },
    dependencies: agentDependencies,
  });

  agent.registerOutboundTransport(new HttpOutboundTransport());
  agent.registerOutboundTransport(new WsOutboundTransport());

  await agent.initialize();
  await agent.wallet.create({ ...agent.config.walletConfig }); // Ensure wallet exists

  console.log('Agent initialized. Creating invitation...');

  // 1. Generate OOB Invitation
  const { outOfBandInvitation } = await agent.modules.outOfBand.createInvitation({
    label: 'Open Verifiable Engine (Debug)',
    goal: 'Connect to receive Proof of Upload credential',
    goalCode: 'issue-vc',
    handshakeProtocols: ['https://didcomm.org/didexchange/1.0'],
    multiUseInvitation: false,
  });

  const inviteJson = outOfBandInvitation.toJSON();
  console.log('\n--- JSON Payload ---');
  console.log(JSON.stringify(inviteJson, null, 2));

  // 2. Generate URL
  const invitationUrl = outOfBandInvitation.toUrl({
    domain: 'http://localhost:3000',
  });

  console.log('\n--- Generated URL ---');
  console.log(invitationUrl);

  // Check URL params
  const url = new URL(invitationUrl);
  const oobParam = url.searchParams.get('oob');
  
  if (oobParam) {
    console.log('\n--- Decoded OOB Param ---');
    try {
      const decoded = Buffer.from(oobParam, 'base64').toString('utf-8');
      console.log(decoded);
    } catch (e) {
      console.error('Failed to decode base64:', e);
    }
  } else {
    console.log('No oob param found in URL');
  }

  await agent.shutdown();
  await agent.wallet.delete();
}

generateInvitation().catch(console.error);











