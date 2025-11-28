import React from 'react';
import { VerifiableLogo } from './VerifiableLogo';

// The trust information data you provided
const trustInfoData = {
  "@context": "https://w3id.org/did-resolution/v1",
  "didDocument": {
    "@context": [
      "https://www.w3.org/ns/did/v1",
      "https://identity.foundation/.well-known/did-configuration/v1",
      "https://w3id.org/security/suites/ed25519-2020/v1"
    ],
    "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
    "verificationMethod": [
      {
        "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1",
        "type": "Ed25519VerificationKey2020",
        "controller": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "publicKeyMultibase": "z6MknBu5uBav736dTXHpAtkjAAKMLvTSNmSadVsSxGQzkS6g"
      }
    ],
    "authentication": [
      "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#key-1"
    ],
    "service": [
      {
        "id": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f#linked-domain",
        "type": "LinkedDomains",
        "serviceEndpoint": "https://originvault.io/.well-known/did-configuration.json"
      }
    ]
  },
  "didResolutionMetadata": {
    "contentType": "application/did",
    "retrieved": "2025-09-11T23:08:32Z",
    "did": {
      "didString": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
      "methodSpecificId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
      "method": "cheqd"
    }
  },
  "didDocumentMetadata": {
    "created": "2024-12-17T07:58:46Z",
    "versionId": "196583e3-8e1e-4d38-b329-cc784481f0ce",
    "linkedResourceMetadata": [
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/05c42198-0b95-401e-8194-a7d20a864203",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "05c42198-0b95-401e-8194-a7d20a864203",
        "resourceName": "OV-StatusListIndex",
        "resourceType": "Metadata",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-10T16:12:54Z",
        "checksum": "aeec82a07821f9f363a17d7bf9147da1726caf0e4f24762178538054ac92e615",
        "previousVersionId": "24df8fdb-56bf-4d96-8462-eea2e4e8c342",
        "nextVersionId": "70979990-7111-41d1-a98b-dcbabf6896f6"
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/06e1861e-0cd9-491c-8128-12824a51d826",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "06e1861e-0cd9-491c-8128-12824a51d826",
        "resourceName": "OV-StatusList2021Suspension",
        "resourceType": "StatusList2021Suspension",
        "mediaType": "application/json",
        "resourceVersion": "2025-08-10T16:43:23.208Z",
        "created": "2025-08-10T16:43:21Z",
        "checksum": "6eed96fe78db9983cb89dc378904290f2f434a6a57d552500408e910ca4dc6c7",
        "previousVersionId": null,
        "nextVersionId": "6f8a21b9-5306-4b7b-9088-5d909f488b69"
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/099c5a57-52fc-4ad1-b170-22f076e44b8d",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "099c5a57-52fc-4ad1-b170-22f076e44b8d",
        "resourceName": "OriginVault Website VC",
        "resourceType": "VerifiableCredential",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-07T02:55:33Z",
        "checksum": "b29ea22f21b824559655057b22ba9a625f3977e8cb731bf1d3d25472e3afcbb5",
        "previousVersionId": null,
        "nextVersionId": "f32c93f7-ba4c-4a1d-89ff-8da7ef8570ed"
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/1659edf6-d1ad-4cce-b5bb-68ae59226bf2",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "1659edf6-d1ad-4cce-b5bb-68ae59226bf2",
        "resourceName": "Contact Us WebPage VC",
        "resourceType": "VerifiableCredential",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-07T02:55:56Z",
        "checksum": "0bfa304be2733dcc0bd0a4c45cd7c178ab7812793eefec7f4a939b06ea43fc11",
        "previousVersionId": null,
        "nextVersionId": "26eb4494-44e7-4ee9-993b-e66635f521f9"
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/26f02891-c276-48af-841a-35154299924e",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "26f02891-c276-48af-841a-35154299924e",
        "resourceName": "OriginVault.io Root Authorisation",
        "resourceType": "VerifiableAuthorisationForTrustChain",
        "mediaType": "application/json",
        "resourceVersion": "67ff6dd6-bd97-4e17-9098-9e7e13471efe",
        "created": "2025-08-09T14:53:38Z",
        "checksum": "af00bb357f8dbccdad869a70ba6ee4147d6ad585a214f675f73e99f2554993d0",
        "previousVersionId": null,
        "nextVersionId": null
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/6122db5f-a8e3-4ee6-a1d7-24e597e561d2",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "6122db5f-a8e3-4ee6-a1d7-24e597e561d2",
        "resourceName": "X509 Certificate",
        "resourceType": "X509Certificate",
        "mediaType": "text/plain; charset=utf-8",
        "resourceVersion": "",
        "created": "2025-09-05T19:03:10Z",
        "checksum": "5a3bc05ee0f5e4baca26119bc05221466c702ccebb7696ca16588ee4e4e2a0e0",
        "previousVersionId": "8d1c6565-5866-4949-98c8-fa58d3ad7278",
        "nextVersionId": null
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/820ee4c5-b65a-4f3f-bdd3-135736cc6fdd",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "820ee4c5-b65a-4f3f-bdd3-135736cc6fdd",
        "resourceName": "schema:Blog",
        "resourceType": "JSONSchemaValidator2020",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-09T14:52:40Z",
        "checksum": "121871ded5a13bc2dc4f93b5250078f2e678c949155a5c912833ea783945341e",
        "previousVersionId": null,
        "nextVersionId": null
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/91319b60-29e6-4991-83a1-bc1295315da7",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "91319b60-29e6-4991-83a1-bc1295315da7",
        "resourceName": "schema:WebSite",
        "resourceType": "JSONSchemaValidator2020",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-09T14:52:51Z",
        "checksum": "edd3065399545988b5a16c5cffcd62e330ff32e69784c03878e93e4ffb22f969",
        "previousVersionId": null,
        "nextVersionId": null
      },
      {
        "resourceURI": "did:cheqd:mainnet:09cce196-d56d-508b-a3cf-ccbb5a51ea6f/resources/eb43c187-a08a-4ebb-abd5-bad483c42f8f",
        "resourceCollectionId": "09cce196-d56d-508b-a3cf-ccbb5a51ea6f",
        "resourceId": "eb43c187-a08a-4ebb-abd5-bad483c42f8f",
        "resourceName": "schema:WebPage",
        "resourceType": "JSONSchemaValidator2020",
        "mediaType": "application/json",
        "resourceVersion": "",
        "created": "2025-08-09T14:53:04Z",
        "checksum": "1d9b5f73598460481a43a3df300322e2d66288193bff20a63b84aaf29f473d3f",
        "previousVersionId": null,
        "nextVersionId": null
      }
    ]
  }
};

/**
 * Example component showing how to use the VerifiableLogo with trust information popup
 */
export const TrustInfoExample: React.FC = () => {
  return (
    <div style={{ padding: '20px' }}>
      <h2>Trust Information Example</h2>
      <p>Click on the logo below to view the trust information popup:</p>
      
      <VerifiableLogo
        showTrustInfo={true}
        trustInfoData={trustInfoData}
        linkToHome={false} // Disable the default link behavior when showing trust info
        height={60}
        alt="OriginVault Logo with Trust Information"
      />
      
      <p style={{ marginTop: '20px', fontSize: '14px', color: '#666' }}>
        This example demonstrates how the VerifiableLogo component can display trust information
        when clicked, showing the DID document, verification methods, and linked resources.
      </p>
    </div>
  );
};

export default TrustInfoExample;
