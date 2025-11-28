import React from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import { theme } from '../theme';

// Mock the VerificationProvider for tests that don't need it
const MockVerificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div data-testid="mock-verification-provider">{children}</div>
);

interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  withRouter?: boolean;
  withTheme?: boolean;
  withVerification?: boolean;
}

const AllTheProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <BrowserRouter>
    <ThemeProvider theme={theme}>
      <MockVerificationProvider>
        {children}
      </MockVerificationProvider>
    </ThemeProvider>
  </BrowserRouter>
);

const customRender = (
  ui: React.ReactElement,
  options: CustomRenderOptions = {}
) => {
  const {
    withRouter = true,
    withTheme = true,
    withVerification = true,
    ...renderOptions
  } = options;

  let Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;

  if (withRouter && withTheme && withVerification) {
    Wrapper = AllTheProviders;
  } else if (withRouter && withTheme) {
    Wrapper = ({ children }) => (
      <BrowserRouter>
        <ThemeProvider theme={theme}>
          {children}
        </ThemeProvider>
      </BrowserRouter>
    );
  } else if (withRouter) {
    Wrapper = ({ children }) => <BrowserRouter>{children}</BrowserRouter>;
  } else if (withTheme) {
    Wrapper = ({ children }) => (
      <ThemeProvider theme={theme}>
        {children}
      </ThemeProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...renderOptions });
};

// Re-export everything
export * from '@testing-library/react';
export { customRender as render };
