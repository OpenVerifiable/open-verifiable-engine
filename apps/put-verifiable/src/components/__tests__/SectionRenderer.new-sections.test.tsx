import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, describe } from 'vitest';
import { SectionRenderer } from '../SectionRenderer';

describe('SectionRenderer - New Section Types', () => {
  describe('FeaturesGridSection', () => {
    test('renders features grid section', () => {
      const section = {
        kind: 'featuresGrid',
        data: {
          title: 'Key Features',
          subtitle: 'Everything you need',
          items: [
            {
              title: 'Universal Schemas',
              description: 'Vendor-neutral schemas',
              icon: 'PublicOutlined',
              benefits: ['Cross-platform', 'No Lock-in']
            }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Key Features')).toBeInTheDocument();
      expect(screen.getByText('Everything you need')).toBeInTheDocument();
      expect(screen.getByText('Universal Schemas')).toBeInTheDocument();
      expect(screen.getByText('Vendor-neutral schemas')).toBeInTheDocument();
      expect(screen.getByText('Cross-platform')).toBeInTheDocument();
      expect(screen.getByText('No Lock-in')).toBeInTheDocument();
    });
  });

  describe('AccordionSection', () => {
    test('renders accordion section', () => {
      const section = {
        kind: 'accordion',
        data: {
          items: [
            {
              title: 'Identity Schemas',
              description: 'Universal patterns',
              cards: [
                {
                  title: 'Person Credential',
                  subtitle: 'Extends DIF Basic Person'
                }
              ]
            }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Identity Schemas')).toBeInTheDocument();
      expect(screen.getByText('Universal patterns')).toBeInTheDocument();
    });

    test('toggles accordion items', () => {
      const section = {
        kind: 'accordion',
        data: {
          items: [
            {
              title: 'Identity Schemas',
              description: 'Universal patterns',
              cards: [
                {
                  title: 'Person Credential',
                  subtitle: 'Extends DIF Basic Person'
                }
              ]
            }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      const accordionButton = screen.getByRole('button');
      expect(accordionButton).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(accordionButton);
      expect(accordionButton).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Person Credential')).toBeInTheDocument();
    });
  });

  describe('CodeStepsSection', () => {
    test('renders code steps section', () => {
      const section = {
        kind: 'codeSteps',
        data: {
          items: [
            {
              title: 'Install',
              code: 'npm install @openverifiable/open-verifiable-types'
            }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Install')).toBeInTheDocument();
      expect(screen.getByText('npm install @openverifiable/open-verifiable-types')).toBeInTheDocument();
    });
  });

  describe('ChipsPanelSection', () => {
    test('renders chips panel section', () => {
      const section = {
        kind: 'chipsPanel',
        data: {
          items: [
            { label: 'W3C VC 2.0' },
            { label: 'W3C DIDs' },
            { label: 'DIF Standards' }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('W3C VC 2.0')).toBeInTheDocument();
      expect(screen.getByText('W3C DIDs')).toBeInTheDocument();
      expect(screen.getByText('DIF Standards')).toBeInTheDocument();
    });
  });

  describe('CTASection', () => {
    test('renders CTA section', () => {
      const section = {
        kind: 'cta',
        data: {
          title: 'Get Involved',
          subtitle: 'Join us in shaping decentralized trust',
          primary: {
            label: 'Contribute on GitHub',
            href: 'https://github.com/openverifiable',
            variant: 'contained',
            external: true
          },
          secondary: {
            label: 'Join Discord',
            href: 'https://discord.gg/openverifiable',
            variant: 'outlined',
            external: true
          }
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Get Involved')).toBeInTheDocument();
      expect(screen.getByText('Join us in shaping decentralized trust')).toBeInTheDocument();
      expect(screen.getByText('Contribute on GitHub')).toBeInTheDocument();
      expect(screen.getByText('Join Discord')).toBeInTheDocument();

      const primaryLink = screen.getByText('Contribute on GitHub').closest('a');
      const secondaryLink = screen.getByText('Join Discord').closest('a');

      expect(primaryLink).toHaveAttribute('href', 'https://github.com/openverifiable');
      expect(primaryLink).toHaveAttribute('target', '_blank');
      expect(secondaryLink).toHaveAttribute('href', 'https://discord.gg/openverifiable');
      expect(secondaryLink).toHaveAttribute('target', '_blank');
    });
  });

  describe('StepsVerticalSection', () => {
    test('renders steps vertical section', () => {
      const section = {
        kind: 'stepsVertical',
        data: {
          items: [
            {
              label: 'Foundation Phase',
              description: 'Establish core schemas'
            },
            {
              label: 'Schema Registry',
              description: 'Deploy universal schema registry'
            }
          ]
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Foundation Phase')).toBeInTheDocument();
      expect(screen.getByText('Establish core schemas')).toBeInTheDocument();
      expect(screen.getByText('Schema Registry')).toBeInTheDocument();
      expect(screen.getByText('Deploy universal schema registry')).toBeInTheDocument();

      // Check for step numbers
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('2')).toBeInTheDocument();
    });
  });

  describe('Unknown Section', () => {
    test('renders unknown section with warning', () => {
      const section = {
        kind: 'unknownType',
        data: {
          title: 'Test',
          content: 'This is a test'
        }
      };

      render(<SectionRenderer section={section} />);

      expect(screen.getByText('Unknown Section: unknownType')).toBeInTheDocument();
      expect(screen.getByText('"title": "Test"')).toBeInTheDocument();
    });
  });
});
