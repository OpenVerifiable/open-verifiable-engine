import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { createTheme } from '@mui/material';
import { TrustInformationPopup } from '../TrustInformationPopup';

// Mock the resolver
jest.mock('../../utils/resolver', () => ({
  getSharedResolver: () => ({
    resolve: jest.fn().mockResolvedValue({
      data: {
        '@context': 'https://w3id.org/did-resolution/v1',
        didDocument: {
          '@context': ['https://www.w3.org/ns/did/v1'],
          id: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f',
          verificationMethod: [
            {
              id: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1',
              type: 'Ed25519VerificationKey2020',
              controller: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f',
              publicKeyMultibase: 'z6MknBu5uBav736dTXHpAtkjAAKMLvTSNmSadVsSxGQzkS6g'
            }
          ],
          authentication: ['did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1'],
          service: [
            {
              id: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#linked-domain',
              type: 'LinkedDomains',
              serviceEndpoint: 'https://originvault.io/.well-known/did-configuration.json'
            }
          ]
        },
        didResolutionMetadata: {
          contentType: 'application/did',
          retrieved: '2025-09-11T23:08:32Z',
          did: {
            didString: 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f',
            methodSpecificId: '09cce196-d56d-508b-a3cf-ccbb5a51ea6f',
            method: 'cheqd'
          }
        },
        didDocumentMetadata: {
          created: '2024-12-17T07:58:46Z',
          versionId: '196583e3-8e1e-4d38-b329-cc784481f0ce',
          linkedResourceMetadata: []
        }
      }
    })
  })
}));

const theme = createTheme();

const renderWithTheme = (component: React.ReactElement) => {
  return render(
    <ThemeProvider theme={theme}>
      {component}
    </ThemeProvider>
  );
};

describe('TrustInformationPopup', () => {
  const mockOnClose = jest.fn();
  const siteDid = 'did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders when open', () => {
    renderWithTheme(
      <TrustInformationPopup
        open={true}
        onClose={mockOnClose}
        siteDid={siteDid}
      />
    );

    expect(screen.getByText('Trust Information')).toBeInTheDocument();
  });

  it('does not render when closed', () => {
    renderWithTheme(
      <TrustInformationPopup
        open={false}
        onClose={mockOnClose}
        siteDid={siteDid}
      />
    );

    expect(screen.queryByText('Trust Information')).not.toBeInTheDocument();
  });

  it('calls onClose when close button is clicked', () => {
    renderWithTheme(
      <TrustInformationPopup
        open={true}
        onClose={mockOnClose}
        siteDid={siteDid}
      />
    );

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('displays DID information when loaded', async () => {
    renderWithTheme(
      <TrustInformationPopup
        open={true}
        onClose={mockOnClose}
        siteDid={siteDid}
      />
    );

    // Wait for the DID data to load
    await screen.findByText(siteDid);
    
    expect(screen.getByText('Decentralized Identifier (DID)')).toBeInTheDocument();
    expect(screen.getByText('Verification Methods')).toBeInTheDocument();
    expect(screen.getByText('Services')).toBeInTheDocument();
    expect(screen.getByText('Trust Indicators')).toBeInTheDocument();
  });

  it('has a button to view full DID document', async () => {
    renderWithTheme(
      <TrustInformationPopup
        open={true}
        onClose={mockOnClose}
        siteDid={siteDid}
      />
    );

    // Wait for the DID data to load
    await screen.findByText(siteDid);
    
    const viewButton = screen.getByRole('button', { name: /view full did document/i });
    expect(viewButton).toBeInTheDocument();
  });
});
