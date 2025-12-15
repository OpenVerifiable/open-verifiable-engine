import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { TrainingPreferences } from '../TrainingPreferences';

// Wrap component with Material-UI theme provider
const renderWithTheme = (component: React.ReactElement) => {
  const theme = createTheme();
  return render(<ThemeProvider theme={theme}>{component}</ThemeProvider>);
};

describe('TrainingPreferences', () => {
  it('should render both checkboxes', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    expect(screen.getByText("Don't allow AI inference on this content")).toBeInTheDocument();
    expect(screen.getByText("Don't allow AI training on this content")).toBeInTheDocument();
  });

  it('should show checkboxes as checked when values are notAllowed', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    checkboxes.forEach((checkbox) => {
      expect(checkbox).toBeChecked();
    });
  });

  it('should show checkboxes as unchecked when values are allowed', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'allowed',
      aiGenerativeTraining: 'allowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(2);
    checkboxes.forEach((checkbox) => {
      expect(checkbox).not.toBeChecked();
    });
  });

  it('should call onChange when aiInference checkbox is toggled', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    const aiInferenceCheckbox = checkboxes[0];

    // Uncheck (change from notAllowed to allowed)
    fireEvent.click(aiInferenceCheckbox);

    expect(mockOnChange).toHaveBeenCalledWith({
      aiInference: 'allowed',
      aiGenerativeTraining: 'notAllowed',
    });
  });

  it('should call onChange when aiGenerativeTraining checkbox is toggled', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    const aiTrainingCheckbox = checkboxes[1];

    // Uncheck (change from notAllowed to allowed)
    fireEvent.click(aiTrainingCheckbox);

    expect(mockOnChange).toHaveBeenCalledWith({
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'allowed',
    });
  });

  it('should disable checkboxes when disabled prop is true', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} disabled />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    checkboxes.forEach((checkbox) => {
      expect(checkbox).toBeDisabled();
    });
  });

  it('should not call onChange when disabled', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'notAllowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} disabled />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);

    // onChange should not be called when disabled
    expect(mockOnChange).not.toHaveBeenCalled();
  });

  it('should handle mixed values correctly', () => {
    const mockOnChange = vi.fn();
    const value = {
      aiInference: 'notAllowed',
      aiGenerativeTraining: 'allowed',
    };

    renderWithTheme(
      <TrainingPreferences value={value} onChange={mockOnChange} />
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes[0]).toBeChecked(); // aiInference: notAllowed
    expect(checkboxes[1]).not.toBeChecked(); // aiGenerativeTraining: allowed
  });
});



