/**
 * Tests for CAWG Training-Mining Assertion Builder
 * 
 * Tests the buildTrainingMiningAssertion function and its integration
 * with ManifestBuilderFactory.
 */

import { describe, it, expect } from 'vitest';
import { ManifestBuilderFactory } from '../builder.js';
import type { TrainingMiningInput } from '../builder.js';

describe('Training-Mining Assertion Builder', () => {
  describe('buildTrainingMiningAssertion', () => {
    it('should create assertion with both aiInference and aiGenerativeTraining set to notAllowed', () => {
      const input: TrainingMiningInput = {
        aiInference: 'notAllowed',
        aiGenerativeTraining: 'notAllowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      expect(trainingMiningAssertion?.data).toBeDefined();

      // Parse JSON data
      const data = JSON.parse(trainingMiningAssertion?.data as string);
      expect(data.entries).toBeDefined();
      expect(data.entries['cawg.ai_inference']).toEqual({ use: 'notAllowed' });
      expect(data.entries['cawg.ai_generative_training']).toEqual({ use: 'notAllowed' });
    });

    it('should create assertion with both set to allowed', () => {
      const input: TrainingMiningInput = {
        aiInference: 'allowed',
        aiGenerativeTraining: 'allowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      const data = JSON.parse(trainingMiningAssertion?.data as string);
      expect(data.entries['cawg.ai_inference']).toEqual({ use: 'allowed' });
      expect(data.entries['cawg.ai_generative_training']).toEqual({ use: 'allowed' });
    });

    it('should create assertion with only aiInference specified', () => {
      const input: TrainingMiningInput = {
        aiInference: 'notAllowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      const data = JSON.parse(trainingMiningAssertion?.data as string);
      expect(data.entries['cawg.ai_inference']).toEqual({ use: 'notAllowed' });
      expect(data.entries['cawg.ai_generative_training']).toBeUndefined();
    });

    it('should create assertion with only aiGenerativeTraining specified', () => {
      const input: TrainingMiningInput = {
        aiGenerativeTraining: 'allowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      const data = JSON.parse(trainingMiningAssertion?.data as string);
      expect(data.entries['cawg.ai_generative_training']).toEqual({ use: 'allowed' });
      expect(data.entries['cawg.ai_inference']).toBeUndefined();
    });

    it('should not create assertion when trainingMining is not provided', () => {
      const builder = ManifestBuilderFactory.create({});

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeUndefined();
    });

    it('should create assertion with mixed values', () => {
      const input: TrainingMiningInput = {
        aiInference: 'notAllowed',
        aiGenerativeTraining: 'allowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      const data = JSON.parse(trainingMiningAssertion?.data as string);
      expect(data.entries['cawg.ai_inference']).toEqual({ use: 'notAllowed' });
      expect(data.entries['cawg.ai_generative_training']).toEqual({ use: 'allowed' });
    });

    it('should use Json format for training-mining assertion', () => {
      const input: TrainingMiningInput = {
        aiInference: 'notAllowed',
        aiGenerativeTraining: 'notAllowed',
      };

      const builder = ManifestBuilderFactory.create({
        trainingMining: input,
      });

      const manifest = builder.getManifestDefinition();
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );

      expect(trainingMiningAssertion).toBeDefined();
      expect(trainingMiningAssertion?.format).toBe('Json');
    });

    it('should work alongside other assertions', () => {
      const builder = ManifestBuilderFactory.create({
        title: 'Test Manifest',
        trainingMining: {
          aiInference: 'notAllowed',
          aiGenerativeTraining: 'notAllowed',
        },
        creativeWork: {
          title: 'Test Creative Work',
          creator: 'Test Creator',
        },
      });

      const manifest = builder.getManifestDefinition();
      
      // Should have training-mining assertion
      const trainingMiningAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'cawg.training-mining'
      );
      expect(trainingMiningAssertion).toBeDefined();

      // Should have creative work assertion
      const creativeWorkAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'stds.schema-org.CreativeWork'
      );
      expect(creativeWorkAssertion).toBeDefined();

      // Should have actions assertion (default)
      const actionsAssertion = manifest.assertions?.find(
        (a: { label?: string }) => a.label === 'c2pa.actions'
      );
      expect(actionsAssertion).toBeDefined();
    });
  });
});



