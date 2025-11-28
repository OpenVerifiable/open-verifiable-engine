import React from 'react';
import { render, screen } from '@testing-library/react';
import { ComponentRegistryRenderer } from '../ComponentRegistry';

// Mock the SchemaRenderer to avoid complex dependencies
jest.mock('../SchemaRenderer', () => ({
  SchemaRenderer: ({ data }: any) => (
    <div data-testid="schema-renderer">
      {data && data['@type'] ? `Schema.org ${data['@type']}` : 'Generic Content'}
    </div>
  ),
}));

describe('ComponentRegistry - WebPage Component', () => {
  const mockSchema = {
    type: 'object',
    properties: {
      '@type': { type: 'string' },
      name: { type: 'string' },
      description: { type: 'string' },
      mainEntity: { type: 'string' },
    },
  };

  const mockUiSchema = {};

  test('renders WebPage component with schema.org structure', () => {
    const mockData = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Test WebPage',
      description: 'A test webpage',
      mainEntity: '<div>Test content</div>',
    };

    render(
      <ComponentRegistryRenderer
        schemaType="WebPage"
        schema={mockSchema}
        uiSchema={mockUiSchema}
        data={mockData}
        contentRef="test-webpage"
        readOnly={true}
      />
    );

    // Should render the WebPage component with semantic markup
    expect(screen.getByRole('article')).toBeInTheDocument();
    expect(screen.getByRole('article')).toHaveAttribute('itemScope');
    expect(screen.getByRole('article')).toHaveAttribute('itemType', 'https://schema.org/WebPage');
  });

  test('renders WebPage with proper semantic structure', () => {
    const mockData = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'OpenVerifiable - Public Trust Infrastructure',
      description: 'Open standards for verifiable content',
      mainEntity: '<h1>Hero Section</h1><p>Content here</p>',
      author: {
        '@type': 'Organization',
        name: 'OpenVerifiable Project',
      },
    };

    render(
      <ComponentRegistryRenderer
        schemaType="WebPage"
        schema={mockSchema}
        uiSchema={mockUiSchema}
        data={mockData}
        contentRef="home-page"
        readOnly={true}
      />
    );

    // Check for semantic structure
    const article = screen.getByRole('article');
    expect(article).toBeInTheDocument();
    
    // Check for name in header
    const header = article.querySelector('header');
    expect(header).toBeInTheDocument();
    
    // Check for main content
    const main = article.querySelector('main[itemProp="mainEntity"]');
    expect(main).toBeInTheDocument();
    
    // Check for author in footer
    const footer = article.querySelector('footer');
    expect(footer).toBeInTheDocument();
  });

  test('falls back to SchemaRenderer for non-schema.org data', () => {
    const mockData = {
      title: 'Regular Page',
      content: 'Regular content without schema.org structure',
    };

    render(
      <ComponentRegistryRenderer
        schemaType="WebPage"
        schema={mockSchema}
        uiSchema={mockUiSchema}
        data={mockData}
        contentRef="regular-page"
        readOnly={true}
      />
    );

    // Should fall back to SchemaRenderer
    expect(screen.getByTestId('schema-renderer')).toBeInTheDocument();
    expect(screen.getByText('Generic Content')).toBeInTheDocument();
  });

  test('handles unknown schema types gracefully', () => {
    const mockData = {
      '@context': 'https://schema.org',
      '@type': 'UnknownType',
      name: 'Unknown Type',
    };

    render(
      <ComponentRegistryRenderer
        schemaType="UnknownType"
        schema={mockSchema}
        uiSchema={mockUiSchema}
        data={mockData}
        contentRef="unknown-page"
        readOnly={true}
      />
    );

    // Should fall back to default SchemaRenderer
    expect(screen.getByTestId('schema-renderer')).toBeInTheDocument();
  });
});
