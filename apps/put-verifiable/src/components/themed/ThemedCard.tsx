import React from 'react';
import {
  Card,
  CardProps,
  CardContent,
  CardHeader,
  CardActions,
  alpha,
  styled,
  useTheme,
  Box,
} from '@mui/material';
import { useTheme as useThemeContext } from '../../contexts/ThemeContext';

// Extended card props to include theme-specific variants
export interface ThemedCardProps extends Omit<CardProps, 'variant'> {
  variant?: 'elevation' | 'outlined' | 'glass' | 'gradient';
  interactive?: boolean;
  header?: React.ReactNode;
  actions?: React.ReactNode;
}

// Styled card component with theme-aware styling
const StyledThemedCard = styled(Card, {
  shouldForwardProp: (prop) => prop !== 'themeVariant' && prop !== 'themeConfig' && prop !== 'interactive',
})<{
  themeVariant: string;
  themeConfig: any;
  interactive: boolean;
}>(({ theme, themeVariant, themeConfig, interactive }) => {
  const config = themeConfig?.components?.cards || {};
  
  // Get border radius from theme config
  const borderRadius = config.borderRadius || theme.shape.borderRadius;
  
  // Get elevation from theme config
  const elevation = config.elevation !== undefined ? config.elevation : 2;

  const baseStyles = {
    borderRadius,
    transition: 'all 0.3s ease-in-out',
    cursor: interactive ? 'pointer' : 'default',
    position: 'relative' as const,
    overflow: 'visible' as const,
    ...(interactive && {
      '&:hover': {
        transform: 'translateY(-4px)',
      },
      '&:active': {
        transform: 'translateY(-2px)',
      },
    }),
  };

  switch (themeVariant) {
    case 'glass':
      return {
        ...baseStyles,
        background: alpha(theme.palette.background.paper, 0.8),
        backdropFilter: 'blur(10px)',
        border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
        boxShadow: `0 8px 32px ${alpha(theme.palette.common.black, 0.1)}`,
        ...(interactive && {
          '&:hover': {
            ...baseStyles['&:hover'],
            background: alpha(theme.palette.background.paper, 0.9),
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
            boxShadow: `0 12px 40px ${alpha(theme.palette.common.black, 0.15)}`,
          },
        }),
      };

    case 'gradient':
      return {
        ...baseStyles,
        background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.05)} 0%, ${alpha(theme.palette.secondary.main, 0.05)} 100%)`,
        border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
        boxShadow: theme.shadows[elevation],
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '3px',
          background: `linear-gradient(90deg, ${theme.palette.primary.main} 0%, ${theme.palette.secondary.main} 100%)`,
          borderRadius: `${borderRadius}px ${borderRadius}px 0 0`,
        },
        ...(interactive && {
          '&:hover': {
            ...baseStyles['&:hover'],
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.08)} 0%, ${alpha(theme.palette.secondary.main, 0.08)} 100%)`,
            border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
            boxShadow: `0 8px 25px ${alpha(theme.palette.primary.main, 0.15)}`,
          },
        }),
      };

    case 'outlined':
      return {
        ...baseStyles,
        background: theme.palette.background.paper,
        border: `2px solid ${theme.palette.divider}`,
        boxShadow: 'none',
        ...(interactive && {
          '&:hover': {
            ...baseStyles['&:hover'],
            border: `2px solid ${theme.palette.primary.main}`,
            boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.15)}`,
          },
        }),
      };

    default: // elevation
      return {
        ...baseStyles,
        background: theme.palette.background.paper,
        boxShadow: theme.shadows[elevation],
        border: 'none',
        ...(interactive && {
          '&:hover': {
            ...baseStyles['&:hover'],
            boxShadow: theme.shadows[Math.min(elevation + 4, 24)],
          },
        }),
      };
  }
});

export const ThemedCard: React.FC<ThemedCardProps> = ({
  variant = 'elevation',
  interactive = false,
  header,
  actions,
  children,
  ...props
}) => {
  const { currentTheme } = useThemeContext();

  // Get card config from theme
  const cardConfig = currentTheme?.components?.cards || {
    variant: 'elevation',
    elevation: 2,
    borderRadius: 12,
  };

  // Use theme config variant if default variant is used
  const effectiveVariant = variant === 'elevation' ? cardConfig.variant : variant;

  return (
    <StyledThemedCard
      themeVariant={effectiveVariant}
      themeConfig={currentTheme}
      interactive={interactive}
      data-card-variant={effectiveVariant}
      data-card-interactive={interactive}
      {...props}
    >
      {header && (
        <CardHeader
          sx={{
            pb: children ? 1 : 2,
          }}
        >
          {header}
        </CardHeader>
      )}
      
      {children && (
        <CardContent sx={{ pt: header ? 0 : undefined }}>
          {children}
        </CardContent>
      )}
      
      {actions && (
        <CardActions sx={{ pt: 0 }}>
          {actions}
        </CardActions>
      )}
    </StyledThemedCard>
  );
};

// Card grid component with theme-aware spacing
export const ThemedCardGrid: React.FC<{
  children: React.ReactNode;
  columns?: 1 | 2 | 3 | 4 | 'auto';
  spacing?: 'compact' | 'normal' | 'spacious';
  minCardWidth?: number;
}> = ({ 
  children, 
  columns = 'auto', 
  spacing = 'normal',
  minCardWidth = 280
}) => {
  const { currentTheme } = useThemeContext();
  
  const getSpacing = () => {
    switch (spacing) {
      case 'compact': return 16;
      case 'spacious': return 32;
      default: return 24;
    }
  };

  const getGridColumns = () => {
    if (columns === 'auto') {
      return `repeat(auto-fit, minmax(${minCardWidth}px, 1fr))`;
    }
    return `repeat(${columns}, 1fr)`;
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: getGridColumns(),
        gap: `${getSpacing()}px`,
        width: '100%',
      }}
      data-card-grid-columns={columns}
      data-card-grid-spacing={spacing}
    >
      {children}
    </Box>
  );
};

// Specialized card variants
export const FeatureCard: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  variant?: ThemedCardProps['variant'];
}> = ({ title, description, icon, action, variant }) => {
  return (
    <ThemedCard variant={variant} interactive={!!action}>
      <Box sx={{ p: 3 }}>
        {icon && (
          <Box sx={{ mb: 2, color: 'primary.main' }}>
            {icon}
          </Box>
        )}
        <Box sx={{ mb: 2 }}>
          <h3 style={{ margin: 0, marginBottom: 8 }}>{title}</h3>
          <p style={{ margin: 0, color: 'text.secondary' }}>{description}</p>
        </Box>
        {action && (
          <Box sx={{ mt: 'auto' }}>
            {action}
          </Box>
        )}
      </Box>
    </ThemedCard>
  );
};

export const StatCard: React.FC<{
  value: string | number;
  label: string;
  subtext?: string;
  trend?: 'up' | 'down' | 'neutral';
  variant?: ThemedCardProps['variant'];
}> = ({ value, label, subtext, trend, variant }) => {
  const theme = useTheme();
  
  const getTrendColor = () => {
    switch (trend) {
      case 'up': return theme.palette.success.main;
      case 'down': return theme.palette.error.main;
      default: return theme.palette.text.secondary;
    }
  };

  return (
    <ThemedCard variant={variant}>
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Box sx={{ mb: 1 }}>
          <div style={{ 
            fontSize: '2rem', 
            fontWeight: 'bold', 
            color: theme.palette.primary.main,
            margin: 0,
          }}>
            {value}
          </div>
        </Box>
        <Box sx={{ mb: subtext ? 1 : 0 }}>
          <div style={{ 
            fontSize: '1rem', 
            fontWeight: 500,
            margin: 0,
          }}>
            {label}
          </div>
        </Box>
        {subtext && (
          <div style={{ 
            fontSize: '0.875rem', 
            color: getTrendColor(),
            margin: 0,
          }}>
            {subtext}
          </div>
        )}
      </Box>
    </ThemedCard>
  );
};
