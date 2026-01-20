# ADR 083: Identity Onboarding Infrastructure

**Status**: Accepted  
**Date**: 2026-01-12  
**Deciders**: Core Engineering Team  
**Migrated From**: OriginVault ADR-0001 (Infrastructure portion)  
**Migration Date**: 2026-01-12  
**Original Decision Date**: 2025-06-26

## Migration Note

This ADR was extracted from OriginVault architecture-decision-records (ADR-0001) as it describes infrastructure patterns for identity onboarding applicable to all OVE-based products, not specific to OriginVault product workflows.

The product-specific onboarding workflow remains in OriginVault ADR-0001.

---

ADR: 083
Title: Identity Onboarding Infrastructure
Date: 2025-06-26
Status: Accepted
Priority: MVP
Principles: [creator_first, user_sovereignty, proof_first_trust, inclusive_integration, community_collaboration, empowerment_over_extraction, privacy_by_design, modular_open_source, security_first, resilience_by_design]
Related_ADRs: [022, 023, 084]
BusinessImpact: >-
  - Enables secure identity onboarding and DID binding infrastructure
Runbook: |
  - Check wallet generation service health
  - Monitor DID creation and storage
---

## Context

OVE-based products need infrastructure for automatic wallet and DID provisioning for new users. This includes:
- Wallet generation (Ethereum/BIP-32 and Cheqd)
- DID creation (did:key, progression to did:cheqd)
- Secure key storage and encryption
- Integration with identity SDKs

## Decision

### Wallet Generation Infrastructure
- **Auto-generate wallets** using standard libraries (ethers.js, cheqd-SDK)
- **Store wallets securely** encrypted with system master key
- **Provide wallet backup** through mnemonic phrase generation
- **Use HD wallet derivation** for key management
- **Encrypt private keys** using AES-256-GCM with system master key
- **Implement secure key derivation** using PBKDF2 with high iteration count

### DID Creation Infrastructure
- **Create did:key immediately** upon wallet generation
- **Derive did:key from wallet** using the wallet's public key
- **Use ov-id-sdk** for DID creation and management
- **Store DID documents** in local database with blockchain backup
- **Support DID progression** from did:key to verified did:cheqd

### Security Infrastructure
- **Encrypt private keys** using AES-256-GCM with system master key
- **Implement secure key derivation** using PBKDF2 with high iteration count
- **Store encrypted keys** in PostgreSQL with proper access controls
- **Provide secure backup** through encrypted mnemonic phrases

## Consequences

### Positive
- **Reusable infrastructure** for all OVE-based products
- **Secure key management** with industry-standard encryption
- **Future-proof architecture** supporting DID progression
- **Integration ready** with existing ov-id-sdk

### Negative
- **Initial complexity** in wallet generation and encryption
- **Storage overhead** for encrypted wallet data
- **Backup responsibility** on users for mnemonic phrases

### Trade-offs
- **Security vs Convenience**: Encrypted storage adds complexity but ensures security
- **Immediate vs Verified**: did:key provides immediate access but lacks verification
- **Centralized vs Decentralized**: Initial centralized storage enables seamless UX

## Mission Alignment & Principle Goals

### Creator First, Always
Infrastructure supports **creator outcomes** by enabling fast, secure onboarding validated through **creator feedback**.

### User Sovereignty
Infrastructure ensures that every user **owns their private keys** and can **export** or **delete** them at any time—guaranteeing **no lock-in** and full **data portability**.

### Proof-First Trust
Infrastructure supports issuing DID-linked **verifiable credentials** after wallet generation so users can present a **cryptographic** proof in a public **audit log**.

### Inclusive Integration
Infrastructure optimised for **low-bandwidth** mobile networks and adheres to WCAG-AA **accessibility** guidelines.

### Community & Collaboration
Onboarding libraries and related tooling will be maintained under an **open source** license with public roadmap.

### Empowerment Over Extraction
Wallet generation infrastructure remains free of **opaque fees** with **transparent pricing**.

### Privacy by Design
Only minimal data (encrypted key material) is stored. All optional analytics require explicit **consent** and comply with **GDPR**/**CCPA**.

### Modular & Open-Source Foundation
Wallet key-generation utilities are published as small, **composable** open-source libraries (e.g., `@openverifiable/ov-keygen`) that wrap mainstream SDKs such as **ethers.js** and the **cheqd-SDK**.

### Security First
Implementation enforces TLS 1.3, AES-256-GCM encryption, and quarterly security reviews to maintain a **secure by default** posture.

### Resilience by Design
Offline wallet creation and graceful degradation are prioritised to guarantee performance for creators on constrained networks.

## References
- ADR-022: Key Management Architecture
- ADR-023: Credential Canonicalization
- ADR-084: Authentication Infrastructure
- OriginVault ADR-0001: Newsroom Onboarding Workflow (product-specific)


