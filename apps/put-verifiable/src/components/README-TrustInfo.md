# Trust Information Popup

This feature allows users to view detailed trust information by clicking on the company logo. The popup displays the DID document, verification methods, and all linked resources and credentials.

## Components

### TrustInformationPopup
A modal dialog that displays comprehensive trust information including:
- DID Document details (identifier, creation date, version)
- Verification methods and authentication
- Service endpoints
- Linked resources grouped by type (VerifiableCredentials, StatusLists, Schemas, etc.)
- Resolution metadata

### VerifiableLogo (Enhanced)
The existing VerifiableLogo component has been enhanced with new props:
- `showTrustInfo?: boolean` - Enable trust information popup on click
- `trustInfoData?: object` - The trust information data to display

## Usage

### Basic Usage
```tsx
import { VerifiableLogo } from './components/VerifiableLogo';

// Your trust information data (DID resolution response)
const trustInfoData = {
  "@context": "https://w3id.org/did-resolution/v1",
  "didDocument": { /* DID document */ },
  "didResolutionMetadata": { /* resolution metadata */ },
  "didDocumentMetadata": { /* document metadata with linked resources */ }
};

// Use the logo with trust information
<VerifiableLogo
  showTrustInfo={true}
  trustInfoData={trustInfoData}
  linkToHome={false} // Disable default link behavior
  height={60}
  alt="Company Logo with Trust Information"
/>
```

### Integration with Navigation
To integrate with the existing navigation system, you can modify the Logo component in Navigation.tsx:

```tsx
const Logo = ({ compact = false }: { compact?: boolean } = {}) => (
  <VerifiableLogo 
    height={compact ? 32 : 40}
    width="auto"
    linkToHome={false} // Disable default link
    showTrustInfo={true} // Enable trust info popup
    trustInfoData={yourTrustData} // Pass your trust data
    alt="OpenVerifiable Logo"
    navVariant={navConfig.variant}
    compact={compact}
    showTextFallback={true}
    textFallback="OpenVerifiable"
  />
);
```

## Features

### Trust Information Display
- **DID Document**: Shows the decentralized identifier, creation date, and version
- **Verification Methods**: Displays cryptographic keys and authentication methods
- **Service Endpoints**: Shows linked domains and other services
- **Linked Resources**: Organized by type with expandable sections:
  - VerifiableCredentials (green)
  - StatusLists (orange)
  - JSON Schemas (blue)
  - X509 Certificates (primary)
  - Images (secondary)
  - Metadata (default)

### User Experience
- Click the logo to open the trust information popup
- Responsive design that works on mobile and desktop
- Expandable sections for different resource types
- Direct link to view full DID document on Cheqd resolver
- Tooltips and helpful icons for better understanding

### Accessibility
- Proper ARIA labels and roles
- Keyboard navigation support
- Screen reader friendly
- High contrast support

## Data Structure

The trust information data should follow the DID resolution format:

```typescript
interface TrustInformationData {
  '@context': string;
  didDocument: {
    '@context': string[];
    id: string;
    verificationMethod: Array<{
      id: string;
      type: string;
      controller: string;
      publicKeyMultibase: string;
    }>;
    authentication: string[];
    service: Array<{
      id: string;
      type: string;
      serviceEndpoint: string;
    }>;
  };
  didResolutionMetadata: {
    contentType: string;
    retrieved: string;
    did: {
      didString: string;
      methodSpecificId: string;
      method: string;
    };
  };
  didDocumentMetadata: {
    created: string;
    versionId: string;
    linkedResourceMetadata: Array<{
      resourceURI: string;
      resourceCollectionId: string;
      resourceId: string;
      resourceName: string;
      resourceType: string;
      mediaType: string;
      resourceVersion: string;
      created: string;
      checksum: string;
      previousVersionId: string | null;
      nextVersionId: string | null;
    }>;
  };
}
```

## Example

See `TrustInfoExample.tsx` for a complete working example with sample data.
