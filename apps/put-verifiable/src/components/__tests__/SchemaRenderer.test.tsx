import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material/styles';
import { BrowserRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { SchemaRenderer } from '../SchemaRenderer';
import { theme } from '../../theme';

// Mock the VerificationProvider
vi.mock('../VerificationProvider', () => ({
  useVerification: () => ({
    verifyContent: vi.fn().mockResolvedValue(true),
  }),
}));

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <ThemeProvider theme={theme}>
      {children}
    </ThemeProvider>
  </BrowserRouter>
);

test('renders schema form correctly', () => {
  const schema = {
    type: 'object',
    title: 'Test Form',
    properties: {
      name: {
        type: 'string',
        title: 'Name',
      },
      email: {
        type: 'string',
        title: 'Email',
        format: 'email',
      },
    },
    required: ['name'],
  };

  render(
    <TestWrapper>
      <SchemaRenderer schema={schema} />
    </TestWrapper>
  );

  expect(screen.getByText('Test Form')).toBeInTheDocument();
  expect(screen.getByLabelText('Name')).toBeInTheDocument();
  expect(screen.getByLabelText('Email')).toBeInTheDocument();
});

test('renders with initial data', () => {
  const schema = {
    type: 'object',
    title: 'Test Form',
    properties: {
      name: {
        type: 'string',
        title: 'Name',
      },
    },
  };

  const data = {
    name: 'John Doe',
  };

  render(
    <TestWrapper>
      <SchemaRenderer schema={schema} data={data} />
    </TestWrapper>
  );

  expect(screen.getByDisplayValue('John Doe')).toBeInTheDocument();
});
