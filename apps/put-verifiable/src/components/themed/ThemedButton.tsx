import React from 'react';
import {
  Button,
  ButtonProps,
  alpha,
  styled,
  useTheme,
} from '@mui/material';
import { useTheme as useThemeContext } from '../../contexts/ThemeContext';

// Extended button props to include theme-specific variants
export interface ThemedButtonProps extends Omit<ButtonProps, 'variant'> {
  variant?: 'filled' | 'outlined' | 'text' | 'gradient' | 'glass';
  buttonType?: 'primary' | 'secondary';
}

// Styled button component with theme-aware styling
const StyledThemedButton = styled(Button, {
  shouldForwardProp: (prop) => prop !== 'themeVariant' && prop !== 'buttonType' && prop !== 'themeConfig',
})<{
  themeVariant: string;
  buttonType: string;
  themeConfig: any;
}>(({ theme, themeVariant, buttonType, themeConfig }) => {
  const config = themeConfig?.components?.buttons || {};
  const isPrimary = buttonType === 'primary';
  
  // Get border radius from theme config
  const getBorderRadius = () => {
    switch (config.borderRadius) {
      case 'none': return 0;
      case 'small': return 4;
      case 'medium': return 8;
      case 'large': return 16;
      case 'pill': return 50;
      default: return theme.shape.borderRadius;
    }
  };

  // Get size-specific styles
  const getSizeStyles = () => {
    switch (config.size) {
      case 'small':
        return {
          fontSize: '0.75rem',
          padding: '6px 12px',
          minWidth: '64px',
        };
      case 'large':
        return {
          fontSize: '1rem',
          padding: '12px 24px',
          minWidth: '120px',
        };
      default: // medium
        return {
          fontSize: '0.875rem',
          padding: '8px 16px',
          minWidth: '80px',
        };
    }
  };

  const baseStyles = {
    borderRadius: getBorderRadius(),
    textTransform: 'none' as const,
    fontWeight: 500,
    transition: 'all 0.2s ease-in-out',
    ...getSizeStyles(),
  };

  const primaryColor = theme.palette.primary.main;
  const secondaryColor = theme.palette.secondary.main;
  const mainColor = isPrimary ? primaryColor : secondaryColor;
  const contrastText = isPrimary ? theme.palette.primary.contrastText : theme.palette.secondary.contrastText;

  switch (themeVariant) {
    case 'gradient':
      return {
        ...baseStyles,
        background: isPrimary 
          ? `linear-gradient(45deg, ${primaryColor} 30%, ${secondaryColor} 90%)`
          : `linear-gradient(45deg, ${secondaryColor} 30%, ${primaryColor} 90%)`,
        color: contrastText,
        border: 'none',
        boxShadow: `0 3px 5px 2px ${alpha(mainColor, 0.3)}`,
        '&:hover': {
          background: isPrimary 
            ? `linear-gradient(45deg, ${theme.palette.primary.dark} 30%, ${theme.palette.secondary.dark} 90%)`
            : `linear-gradient(45deg, ${theme.palette.secondary.dark} 30%, ${theme.palette.primary.dark} 90%)`,
          boxShadow: `0 6px 10px 4px ${alpha(mainColor, 0.3)}`,
          transform: 'translateY(-2px)',
        },
        '&:active': {
          transform: 'translateY(0)',
        },
      };

    case 'glass':
      return {
        ...baseStyles,
        background: alpha(mainColor, 0.1),
        backdropFilter: 'blur(10px)',
        border: `1px solid ${alpha(mainColor, 0.2)}`,
        color: mainColor,
        '&:hover': {
          background: alpha(mainColor, 0.2),
          border: `1px solid ${alpha(mainColor, 0.3)}`,
          transform: 'translateY(-1px)',
          boxShadow: `0 4px 8px ${alpha(mainColor, 0.2)}`,
        },
        '&:active': {
          transform: 'translateY(0)',
        },
      };

    case 'outlined':
      return {
        ...baseStyles,
        background: 'transparent',
        border: `2px solid ${mainColor}`,
        color: mainColor,
        '&:hover': {
          background: alpha(mainColor, 0.04),
          borderColor: theme.palette.mode === 'light' 
            ? (isPrimary ? theme.palette.primary.dark : theme.palette.secondary.dark)
            : (isPrimary ? theme.palette.primary.light : theme.palette.secondary.light),
          transform: 'translateY(-1px)',
          boxShadow: `0 2px 4px ${alpha(mainColor, 0.2)}`,
        },
        '&:active': {
          transform: 'translateY(0)',
        },
      };

    case 'text':
      return {
        ...baseStyles,
        background: 'transparent',
        border: 'none',
        color: mainColor,
        '&:hover': {
          background: alpha(mainColor, 0.04),
          transform: 'translateY(-1px)',
        },
        '&:active': {
          transform: 'translateY(0)',
        },
      };

    default: // filled
      return {
        ...baseStyles,
        background: mainColor,
        color: contrastText,
        border: 'none',
        '&:hover': {
          background: theme.palette.mode === 'light' 
            ? (isPrimary ? theme.palette.primary.dark : theme.palette.secondary.dark)
            : (isPrimary ? theme.palette.primary.light : theme.palette.secondary.light),
          transform: 'translateY(-1px)',
          boxShadow: `0 4px 8px ${alpha(mainColor, 0.3)}`,
        },
        '&:active': {
          transform: 'translateY(0)',
        },
        '&:disabled': {
          background: theme.palette.action.disabledBackground,
          color: theme.palette.action.disabled,
          transform: 'none',
          boxShadow: 'none',
        },
      };
  }
});

export const ThemedButton: React.FC<ThemedButtonProps> = ({
  variant = 'filled',
  buttonType = 'primary',
  children,
  ...props
}) => {
  const { currentTheme } = useThemeContext();
  const theme = useTheme();

  // Get button config from theme
  const buttonConfig = currentTheme?.components?.buttons || {
    primaryVariant: 'filled',
    secondaryVariant: 'outlined',
    borderRadius: 'medium',
    size: 'medium',
  };

  // Determine which variant to use based on button type and theme config
  const effectiveVariant = variant === 'filled' 
    ? (buttonType === 'primary' ? buttonConfig.primaryVariant : buttonConfig.secondaryVariant)
    : variant;

  return (
    <StyledThemedButton
      themeVariant={effectiveVariant}
      buttonType={buttonType}
      themeConfig={currentTheme}
      data-button-variant={effectiveVariant}
      data-button-type={buttonType}
      {...props}
    >
      {children}
    </StyledThemedButton>
  );
};

// Convenience components for common button types
export const PrimaryButton: React.FC<Omit<ThemedButtonProps, 'buttonType'>> = (props) => (
  <ThemedButton buttonType="primary" {...props} />
);

export const SecondaryButton: React.FC<Omit<ThemedButtonProps, 'buttonType'>> = (props) => (
  <ThemedButton buttonType="secondary" {...props} />
);

// Button group component with theme-aware spacing
export const ThemedButtonGroup: React.FC<{
  children: React.ReactNode;
  spacing?: 'compact' | 'normal' | 'spacious';
  direction?: 'row' | 'column';
}> = ({ children, spacing = 'normal', direction = 'row' }) => {
  const { currentTheme } = useThemeContext();
  
  const getSpacing = () => {
    switch (spacing) {
      case 'compact': return 1;
      case 'spacious': return 3;
      default: return 2;
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: direction,
        gap: `${getSpacing() * 8}px`,
        alignItems: direction === 'row' ? 'center' : 'stretch',
      }}
      data-button-group-spacing={spacing}
      data-button-group-direction={direction}
    >
      {children}
    </div>
  );
};
