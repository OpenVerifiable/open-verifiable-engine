# C2PA Attacks Integration

This directory contains the integration for security attack testing using the `c2pa-attacks` tool.

## Quick Start

### Fast Path (Core Fixtures Only)

Run Vitest tests against committed attack fixtures (no Rust toolchain required):

```bash
pnpm test:attacks:unit
```

### Full Path (Generate + Test)

Generate attack files and validate them:

```bash
# Prerequisite: Install c2pa-attacks binary
# The c2pa-attacks source repository will be automatically cloned if missing
cargo install --git https://github.com/contentauth/c2pa-rs --rev main c2pa-attacks

# Run full suite (will auto-clone repo and generate fixtures if needed)
pnpm test:attacks
```

**Note**: The `c2pa-attacks` source repository is automatically cloned from [https://github.com/contentauth/c2pa-attacks](https://github.com/contentauth/c2pa-attacks) if it doesn't exist. The binary is installed from the `c2pa-rs` repository.

## Files

- **`attacks.config.json`**: Configuration for attack test cases, pinned commit, and API settings
- **`run-attacks.ts`**: TypeScript orchestrator that generates attack files and validates them
- **`generate-core-fixtures.ts`**: One-time script to generate canonical fixtures for committing

## Configuration

Edit `attacks.config.json` to:

- **Add new test cases**: Add entries to the `testCases` array
- **Change pinned commit**: Update `c2paAttacks.rev` with a new commit hash
- **Modify API URL**: Update `apiUrl` for different environments
- **Adjust formats**: Add/remove formats from the `formats` array

### Test Case Structure

```json
{
  "id": "unique-test-id",
  "name": "Human-readable name",
  "attackFile": "attacks/xss.attack",
  "manifest": "sample/test.json",
  "field": "title",
  "format": "jpeg",
  "expectedResult": "reject",
  "core": true
}
```

- **`id`**: Unique identifier (used for output filenames)
- **`name`**: Display name for reports
- **`attackFile`**: Path to attack payload file (relative to c2pa-attacks directory)
- **`manifest`**: Path to manifest template (relative to c2pa-attacks directory)
- **`field`**: Manifest field to inject attack into (`title`, `author`, etc.)
- **`format`**: Output image format (`jpeg`, `png`)
- **`expectedResult`**: Expected validation result (`reject` or `accept`)
- **`core`**: If `true`, fixture is committed to repo; if `false`, generated on-demand

## Generating Core Fixtures

To generate new core fixtures for committing to the repository:

```bash
# Requires c2pa-attacks binary
pnpm tsx scripts/attacks/generate-core-fixtures.ts
```

This will:
1. Generate attack files for all test cases with `core: true`
2. Save them to `tests/fixtures/attacks/core/`
3. Create a `manifest.json` mapping file

**Note**: Only commit fixtures that are stable and representative. Too many fixtures bloat the repository.

## Troubleshooting

### c2pa-attacks binary not found

**Error**: `c2pa-attacks binary not found`

**Solution**:
```bash
cargo install --git https://github.com/contentauth/c2pa-rs --rev 2a8881ae5c4022bd98793cac7058a1bcd68e7039 c2pa-attacks
```

### c2pa-attacks directory not found

**Error**: `c2pa-attacks directory not found`

**Solution**: The repository should be automatically cloned. If cloning fails:
- Ensure `git` is installed
- Check network connectivity
- Verify the repository URL in `attacks.config.json` is correct
- Manually clone: `git clone https://github.com/contentauth/c2pa-attacks <path>`

### Attack generation fails

**Possible causes**:
- Missing sample image (`sample/C.jpg`)
- Missing manifest file (`sample/test.json`)
- Missing attack file (`attacks/xss.attack`)
- Invalid c2pa-attacks binary version

**Solution**: Verify all required files exist in the c2pa-attacks directory.

### Validation errors

**If validation fails**:
- Check that the engine API is running (if using API validation)
- Verify the attack file was generated correctly
- Check that the expected result matches the actual behavior

## Adding New Test Cases

1. **Create attack payload file** (if needed):
   ```bash
   echo "your attack payload" > /path/to/c2pa-attacks/attacks/my-attack.attack
   ```

2. **Add test case to config**:
   ```json
   {
     "id": "my-attack",
     "name": "My Attack Description",
     "attackFile": "attacks/my-attack.attack",
     "manifest": "sample/test.json",
     "field": "title",
     "format": "jpeg",
     "expectedResult": "reject",
     "core": false
   }
   ```

3. **Run tests**:
   ```bash
   pnpm test:attacks
   ```

4. **If it should be a core fixture**:
   - Set `"core": true`
   - Run `pnpm tsx scripts/attacks/generate-core-fixtures.ts`
   - Commit the generated fixture

## CI Integration

Attack tests run in CI via `.github/workflows/attacks.yml`:

- **Triggers**: PRs with `security` label, weekly schedule, manual dispatch
- **Steps**: Install Rust, install pinned c2pa-attacks, run tests, upload artifacts
- **Artifacts**: Test report JSON and failure samples (if any)

## References

- [c2pa-attacks README](https://github.com/contentauth/c2pa-rs/tree/main/cli)
- [C2PA Specification](https://c2pa.org)
- [OWASP Testing Guide](https://owasp.org/www-project-web-security-testing-guide/)

