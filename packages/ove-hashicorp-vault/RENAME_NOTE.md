# Package Rename: Manual Step Required

**Status**: Package name updated, directory rename pending  
**Date**: 2026-01-12

## What Was Done

- ✅ Package name updated: `@ove/vault-config` → `@ove/hashicorp-vault`
- ✅ All import statements updated
- ✅ README updated to clarify HashiCorp Vault (not product vault)
- ✅ All package.json dependencies updated

## Manual Step Required

**The directory must be manually renamed:**

```bash
cd packages/
mv ove-vault-config ove-hashicorp-vault
```

**After renaming:**
1. Update `pnpm-workspace.yaml` if it references the directory
2. Update any build scripts or CI/CD that reference the directory path
3. Run `pnpm install` to update workspace links
4. Verify all tests pass

## Why This Rename

- Clarifies that this package is for HashiCorp Vault (infrastructure), not product vaults
- Aligns with ADR-087 (Repository Boundary Enforcement)
- Prevents confusion between infrastructure vault and product vault concepts

## References

- ADR-087: Repository Boundary Enforcement
- ADR-001: Entity-Native Architecture


