import { describe, it, expectTypeOf } from 'vitest';
import type { 
  C2PAManifestStore, 
  UploadResult, 
  Action, 
  Ingredient,
  ValidationStatus 
} from '../generated/types.js';

describe('Generated Types', () => {
  it('should have correct C2PAManifestStore structure', () => {
    expectTypeOf<C2PAManifestStore>().toHaveProperty('active_manifest');
    expectTypeOf<C2PAManifestStore>().toHaveProperty('manifests');
    expectTypeOf<C2PAManifestStore>().toHaveProperty('validation_state');
  });

  it('should have correct UploadResult structure', () => {
    expectTypeOf<UploadResult>().toHaveProperty('hash');
    expectTypeOf<UploadResult>().toHaveProperty('c2paPresent');
    expectTypeOf<UploadResult>().toHaveProperty('flags');
    expectTypeOf<UploadResult>().toHaveProperty('validationStatus');
  });

  it('should have correct Action structure', () => {
    expectTypeOf<Action>().toHaveProperty('action');
    expectTypeOf<Action>().toHaveProperty('when');
    expectTypeOf<Action>().toHaveProperty('softwareAgent');
    expectTypeOf<Action>().toHaveProperty('parameters');
  });

  it('should have correct Ingredient structure', () => {
    expectTypeOf<Ingredient>().toHaveProperty('relationship');
    expectTypeOf<Ingredient>().toHaveProperty('dc:title');
    expectTypeOf<Ingredient>().toHaveProperty('validationResults');
  });

  it('should have correct ValidationStatus structure', () => {
    expectTypeOf<ValidationStatus>().toHaveProperty('code');
    expectTypeOf<ValidationStatus>().toHaveProperty('kind');
  });
});
