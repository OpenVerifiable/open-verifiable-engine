import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { IdentityOptions } from '../IdentityOptions';

// Wrap component with Material-UI theme provider
const renderWithTheme = (component: React.ReactElement) => {
  const theme = createTheme();
  return render(<ThemeProvider theme={theme}>{component}</ThemeProvider>);
};

describe('IdentityOptions', () => {
  describe('when not authenticated', () => {
    it('should show info alert instead of options', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={false}
          includeIdentity={false}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      expect(
        screen.getByText('Sign in to include your verified identity in the C2PA manifest')
      ).toBeInTheDocument();
      expect(screen.queryByText('Include my verified identity (CAWG Identity Assertion)')).not.toBeInTheDocument();
    });
  });

  describe('when authenticated', () => {
    it('should render checkbox for including identity', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={false}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      expect(
        screen.getByText('Include my verified identity (CAWG Identity Assertion)')
      ).toBeInTheDocument();
    });

    it('should not show role selector when includeIdentity is false', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={false}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      expect(screen.queryByLabelText('Your Role')).not.toBeInTheDocument();
    });

    it('should show role selector when includeIdentity is true', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={true}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      expect(screen.getByLabelText('Your Role')).toBeInTheDocument();
    });

    it('should call onIncludeIdentityChange when checkbox is toggled', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={false}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      const checkbox = screen.getByRole('checkbox');
      fireEvent.click(checkbox);

      expect(mockOnIncludeIdentityChange).toHaveBeenCalledWith(true);
    });

    it('should call onRolesChange when role is selected', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={true}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      const roleSelect = screen.getByLabelText('Your Role');
      fireEvent.mouseDown(roleSelect);

      const contributorOption = screen.getByText('Contributor');
      fireEvent.click(contributorOption);

      expect(mockOnRolesChange).toHaveBeenCalledWith(['cawg.contributor']);
    });

    it('should display all available roles', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={true}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      const roleSelect = screen.getByLabelText('Your Role');
      fireEvent.mouseDown(roleSelect);

      expect(screen.getByText('Creator')).toBeInTheDocument();
      expect(screen.getByText('Contributor')).toBeInTheDocument();
      expect(screen.getByText('Editor')).toBeInTheDocument();
      expect(screen.getByText('Publisher')).toBeInTheDocument();
    });

    it('should use default role cawg.creator when roles array is empty', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={true}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={[]}
          onRolesChange={mockOnRolesChange}
        />
      );

      const roleSelect = screen.getByLabelText('Your Role');
      expect(roleSelect).toHaveTextContent('Creator');
    });

    it('should show checkbox as checked when includeIdentity is true', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={true}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).toBeChecked();
    });

    it('should show checkbox as unchecked when includeIdentity is false', () => {
      const mockOnIncludeIdentityChange = vi.fn();
      const mockOnRolesChange = vi.fn();

      renderWithTheme(
        <IdentityOptions
          isAuthenticated={true}
          includeIdentity={false}
          onIncludeIdentityChange={mockOnIncludeIdentityChange}
          roles={['cawg.creator']}
          onRolesChange={mockOnRolesChange}
        />
      );

      const checkbox = screen.getByRole('checkbox');
      expect(checkbox).not.toBeChecked();
    });
  });
});



