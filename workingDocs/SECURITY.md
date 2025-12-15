# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

**Please do NOT report security vulnerabilities through public GitHub issues.**

### How to Report

1. **Email**: security@openverifiable.org (to be configured)
2. **PGP Key**: [Link to PGP key] (future)
3. **Expected Response**: Within 48 hours

### What to Include

- Description of the vulnerability
- Steps to reproduce
- Affected versions
- Potential impact
- Suggested fix (if any)

## Security Measures

### Current Implementation

- **Encryption**: AES-256-GCM for sensitive metadata
- **Signatures**: Ed25519 cryptographic signatures on VCs
- **Validation**: File size limits, MIME type whitelist
- **Error Handling**: Structured responses (no stack traces to clients)

### Planned (Future Epics)

- **TEE/HSM**: Trusted Execution Environment for C2PA signing (Epic 5)
- **Rate Limiting**: IP-based and session-based throttling (Epic 2)
- **Authentication**: Logto OAuth integration (Epic 2)
- **Audit Logs**: Immutable event logging (Epic 4)

## Known Limitations

### Epic 1 Scope

1. **LocalSigner**: Uses ephemeral keys (development only). **Use StudioSigner for production.**
2. **No Authentication**: Endpoints are public (Epic 2 will add Logto)
3. **No Rate Limiting**: Vulnerable to abuse (Epic 2)

### Recommendations

- **Development**: Use local cluster with `LocalSigner`
- **Testnet**: Use `StudioSigner` with Cheqd testnet DIDs
- **Production**: Wait for Epic 5 (TEE/HSM integration)

## Disclosure Policy

We follow **responsible disclosure**:

1. Report received → Acknowledged within 48h
2. Fix developed → Coordinated with reporter
3. Patch released → CVE assigned (if applicable)
4. Public disclosure → 90 days after patch or by agreement

## Security Updates

Subscribe to releases on GitHub to receive security notifications.

## Contact

- **General Inquiries**: info@openverifiable.org
- **Security Issues**: security@openverifiable.org


