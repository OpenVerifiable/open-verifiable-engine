# C2PA Conformance Submission - Final Checklist

Use this checklist to ensure you're ready to submit to the C2PA Conformance Program.

---

## Pre-Submission Requirements

### 1. Configuration ✅

- [ ] `.ove-conformance.json` created and customized
  - [ ] Product name (your actual product)
  - [ ] Organization name (legal entity)
  - [ ] Distinguished Name (CN, O, C)
  - [ ] Capabilities (formats you support)
  - [ ] Security configuration

### 2. Certificates ✅

- [ ] Certificate obtained from C2PA Trust List CA (SSL.com)
- [ ] Private key encrypted (AES-256-GCM)
- [ ] Keys stored in Vault OR encrypted file
- [ ] Certificate validity checked (≤366 days)
- [ ] NO plaintext keys anywhere

**Verify**:
```bash
# Check encrypted key exists
ls examples/private_key.encrypted.json

# Verify certificate
openssl x509 -in examples/certificate.pem -text -noout
```

### 3. Testing ✅

- [ ] All security tests passing (27 tests)
- [ ] Integration tests passing (6 tests)
- [ ] Credential verification tests passing (12 tests)
- [ ] End-to-end signing test passing (1 test) **CRITICAL**
- [ ] Coverage ≥85% (we have 97.82%)

**Verify**:
```bash
# Run critical tests
cd packages/ove-c2pa
C2PA_KEY_PASSWORD=your-password pnpm test src/security/__tests__/ src/__tests__/integration-security.test.ts src/__tests__/credential-verification.test.ts src/__tests__/end-to-end-signing.test.ts

# Should see: 46 tests passing
```

### 4. Security Scanning ✅

- [ ] GitHub Actions workflow active
- [ ] Trivy scanning configured
- [ ] npm audit running
- [ ] 90-day SLA enforcement script
- [ ] No CRITICAL/HIGH vulnerabilities >90 days old

**Verify**:
```bash
node packages/ove-cli/src/check-vulnerability-age.js
# Should pass with no violations
```

### 4a. Download CI Artifacts ✅

**Required**: Download security scan artifacts from GitHub Actions

- [ ] Download `trivy-scan-results` artifact (Trivy vulnerability scan)
- [ ] Download `npm-audit-results` artifact (NPM dependency audit)
- [ ] Download `sbom-files` artifact (SBOM in CycloneDX + SPDX formats)

**How to Download**:
```bash
# Option 1: Via GitHub Actions UI
# 1. Go to Actions → Latest workflow run
# 2. Scroll to "Artifacts" section
# 3. Download all three artifacts

# Option 2: Via GitHub CLI
gh run list --workflow=c2pa-security.yml
gh run download <run-id> -n trivy-scan-results
gh run download <run-id> -n npm-audit-results
gh run download <run-id> -n sbom-files
```

**What You Get**:
- `trivy-results.txt` + `trivy-results.json` - Vulnerability scan evidence
- `npm-audit-results.json` - Dependency audit evidence
- `sbom.cyclonedx.json` + `sbom.spdx.json` - SBOM evidence

**Use For**: O.3 and O.4 Static Evidence requirements

---

## Documentation Generation

### 5. Generate Documents

```bash
# Generate all conformance documents
npm run ove generate-docs

# Output: docs/ directory with:
# - SECURITY_ARCHITECTURE.md (Appendix C)
# - PRODUCT_DESCRIPTION.md
# - TOE_DESCRIPTION.md
# - FUNCTIONAL_SPECIFICATION.md
```

### 6. Complete Manual Sections

- [ ] Open each generated document
- [ ] Find sections marked `<!-- MANUAL: ... -->`
- [ ] Complete with your specific details
- [ ] Add architecture diagrams (use Mermaid)
- [ ] Add performance metrics (if available)
- [ ] Review all `{{PLACEHOLDER}}` values

**Manual sections typically**:
- Organization address and contact info
- Specific use cases
- Performance characteristics
- Monitoring setup details

### 7. Collect Evidence

```bash
# Auto-collect evidence from code
npm run ove collect-evidence

# Output: docs/EVIDENCE.md
# Contains references to all @conformance annotations in code
```

**Review**:
- [ ] All evidence files exist
- [ ] References are correct
- [ ] Coverage is complete (O.1 through O.6)

### 7a. Include CI Artifacts in Evidence

**Required**: Add CI artifacts to evidence collection

- [ ] Extract downloaded CI artifacts to a temporary directory
- [ ] Copy artifacts to evidence directory:
  ```bash
  # After downloading artifacts, extract and copy:
  mkdir -p c2pa-submission/evidence/ci-artifacts
  cp trivy-results.json c2pa-submission/evidence/ci-artifacts/
  cp npm-audit-results.json c2pa-submission/evidence/ci-artifacts/
  cp sbom.cyclonedx.json c2pa-submission/evidence/ci-artifacts/
  cp sbom.spdx.json c2pa-submission/evidence/ci-artifacts/
  ```

**Reference in Security Architecture Document**:
- [ ] Add CI artifacts to O.3 Static Evidence section
- [ ] Reference workflow file (`.github/workflows/c2pa-security.yml`)
- [ ] Document tools used (Trivy, npm audit, Anchore SBOM)
- [ ] Include artifact files as attachments

---

## Submission Package

### 8. Create Package

```bash
# Package everything
npm run ove package

# Output: c2pa-submission/ directory
```

**Verify package contains**:
- [ ] SECURITY_ARCHITECTURE.md (Appendix C)
- [ ] PRODUCT_DESCRIPTION.md
- [ ] TOE_DESCRIPTION.md
- [ ] FUNCTIONAL_SPECIFICATION.md
- [ ] evidence/ directory (code references)
  - [ ] CI artifacts (trivy-results.json, npm-audit-results.json, SBOM files)
  - [ ] Workflow configuration (c2pa-security.yml)
  - [ ] Code evidence files
- [ ] demonstration-assets/ (signed images)
- [ ] README.txt (submission instructions)

### 9. Create Demonstration Assets

**Required**: Provide sample signed images

```bash
# Start server
C2PA_KEY_PASSWORD=your-password npm run ove server

# Sign test images / video (BMFF)
curl -F "file=@examples/no-cred.png" http://localhost:3000/v1/sign -o demo-signed-png.png
curl -F "file=@test-image.jpg" http://localhost:3000/v1/sign -o demo-signed-jpeg.jpg
curl -F "file=@test-video.mp4" http://localhost:3000/v1/sign -o demo-signed-video.mp4

# Copy to submission
cp demo-*.* c2pa-submission/demonstration-assets/
```

**Validate**:
- [ ] Open in Adobe Content Credentials Verify
- [ ] Verify with c2patool
- [ ] Screenshot verification results
- [ ] Add to submission package

### 10. Final Review

**Review Checklist**:
- [ ] All documents complete (no `<!-- MANUAL -->` remaining)
- [ ] All `{{PLACEHOLDERS}}` filled
- [ ] Evidence files referenced exist
- [ ] CI artifacts included in evidence directory
- [ ] CI artifacts referenced in Security Architecture Document
- [ ] Demonstration assets validate correctly
- [ ] Organization info correct
- [ ] Contact information correct

---

## C2PA Submission Process

### 11. Expression of Interest

**URL**: https://c2pa.org/conformance

**Required Information**:
- Product name: [From your config]
- Organization: [From your config]
- Implementation class: Backend
- Target level: 1
- Supported formats: image/jpeg, image/png, video/mp4, video/quicktime, etc. (see `getSupportedFormats()`)

### 12. Legal Agreement

**Linux Foundation** will contact you to sign:
- C2PA Generator Product Legal Agreement
- Liability and compliance terms
- Conformance program requirements

**Timeline**: ~1 week for legal review

### 13. Submit Materials

**Upload**:
1. All documents from c2pa-submission/
2. Demonstration assets
3. Test results
4. Architecture diagrams
5. CI artifacts (Trivy, npm audit, SBOM files)

**Via**: C2PA conformance portal or email to conformance team

**Note**: CI artifacts provide evidence for O.3 and O.4 requirements (vulnerability scanning and SBOM generation). Include them in the evidence/ directory.

### 14. Technical Review

**Reviewer**: Scott Perry or C2PA technical team

**Timeline**: 1-2 weeks

**May request**:
- Additional documentation
- Clarifications on security
- Test instances for verification

### 15. Approval

**Once approved**:
- Added to C2PA Conforming Products List
- Receive CPL Record ID (UUID)
- Can market as "C2PA Level 1 Conforming"

**Timeline**: Total 3-4 weeks from submission to approval

---

## Pre-Submission Test

### Run This Test Sequence

```bash
# 1. Build
pnpm build
# Expected: All 5 packages build successfully

# 2. Lint
pnpm lint
# Expected: 0 errors (benign warnings ok)

# 3. Security tests
cd packages/ove-c2pa
C2PA_KEY_PASSWORD=your-password pnpm test src/security/__tests__/
# Expected: 27 tests passing

# 4. Integration tests
C2PA_KEY_PASSWORD=your-password pnpm test src/__tests__/integration-security.test.ts
# Expected: 6 tests passing

# 5. End-to-end signing
C2PA_KEY_PASSWORD=your-password pnpm test src/__tests__/end-to-end-signing.test.ts
# Expected: 1 test passing ✅ THE PROOF

# 6. Credential verification
pnpm test src/__tests__/credential-verification.test.ts
# Expected: 12 tests passing

# 7. Generate docs
cd ../..
npm run ove generate-docs
# Expected: 4 documents created in docs/

# 8. Package submission
npm run ove package
# Expected: c2pa-submission/ directory created
```

**If all pass**: ✅ Ready to submit!

---

## Troubleshooting

### "Missing documents"
- Run: `npm run ove generate-docs`
- Check: docs/ directory for output

### "Encrypted key not found"
- Check: examples/private_key.encrypted.json exists
- Create: `tsx packages/ove-cli/src/encrypt-example-key.ts`

### "Tests failing"
- Set: C2PA_KEY_PASSWORD environment variable
- Check: examples/private_key.encrypted.json exists

### "Build fails"
- Run: `pnpm install`
- Check: All package.json files have correct dependencies

---

## Success Criteria

You're ready to submit when:

- ✅ All tests passing (46 critical tests)
- ✅ All documents generated and reviewed
- ✅ All manual sections completed
- ✅ Demonstration assets validate in Adobe Verify
- ✅ No plaintext keys anywhere (enforced)
- ✅ Security scanning active
- ✅ Package created successfully

**Expected Timeline**: 3-4 weeks from submission to C2PA approval

---

*This checklist ensures you meet all C2PA Generator Product requirements for Level 1 conformance.*



