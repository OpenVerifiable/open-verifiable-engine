import React from 'react';
import { useTheme as useMuiTheme } from '@mui/material/styles';
import { Box, Container, alpha } from '@mui/material';
import { useTheme as useThemeContext } from '../../contexts/ThemeContext';
import { SectionData, SectionRendererProps } from '../SectionRenderer';
import { ThemedCard, ThemedCardGrid } from './ThemedCard';
import { PrimaryButton, SecondaryButton } from './ThemedButton';
import './ThemedSectionRenderer.css';

// Enhanced layout wrapper component with theme-aware styling
const ThemedLayoutWrapper: React.FC<{ 
  section: SectionData; 
  children: React.ReactNode;
}> = ({ section, children }) => {
  const { currentTheme } = useThemeContext();
  const theme = useMuiTheme();
  
  const { layout, style } = section;
  const layoutConfig = currentTheme?.layouts || {};
  
  // Get container variant from theme or section config
  const containerVariant = layout?.containerVariant || layoutConfig.sections?.containerVariant || 'contained';
  
  // Get spacing from theme or section config
  const spacingConfig = layout?.spacing || layoutConfig.sections?.spacing || 'medium';
  
  const getSpacing = () => {
    switch (spacingConfig) {
      case 'none': return 0;
      case 'small': return 2;
      case 'large': return 6;
      default: return 4; // medium
    }
  };

  const getContainerStyles = () => {
    switch (containerVariant) {
      case 'full-width':
        return { maxWidth: 'none', px: 0 };
      case 'fluid':
        return { maxWidth: '100%', px: 2 };
      default: // contained
        return { maxWidth: 'xl', px: 2 };
    }
  };

  // Generate layout styles and classes
  const layoutStyles = getLayoutStyles(layout, theme, layoutConfig);
  const layoutClasses = getLayoutClasses(layout);
  const customClasses = style?.className || '';
  const combinedClasses = `themed-section-${section.kind} ${layoutClasses} ${customClasses}`.trim();

  return (
    <Box
      className={combinedClasses}
      sx={{
        py: getSpacing(),
        ...layoutStyles,
      }}
      data-section-kind={section.kind}
      data-container-variant={containerVariant}
      data-spacing={spacingConfig}
    >
      {style?.customCSS && (
        <style>
          {`.themed-section-${section.kind} { ${style.customCSS} }`}
        </style>
      )}
      
      <Container {...getContainerStyles()}>
        {children}
      </Container>
    </Box>
  );
};

// Layout utility functions with theme awareness
const getLayoutStyles = (
  layout?: SectionData['layout'], 
  theme?: any,
  layoutConfig?: any
): React.CSSProperties => {
  if (!layout && !layoutConfig) return {};

  const styles: React.CSSProperties = {};

  // Background handling with theme awareness
  if (layout?.background) {
    const { type, color, gradientFrom, gradientTo, pattern } = layout.background;
    
    if (type === 'solid' && color) {
      styles.background = color;
    } else if (type === 'gradient' && gradientFrom && gradientTo) {
      styles.background = `linear-gradient(135deg, ${gradientFrom} 0%, ${gradientTo} 100%)`;
    } else if (type === 'pattern' && pattern) {
      styles.background = pattern;
    }
  }

  // Alignment
  if (layout?.alignment) {
    styles.textAlign = layout.alignment;
  }

  return styles;
};

const getLayoutClasses = (layout?: SectionData['layout']): string => {
  if (!layout) return '';

  const classes: string[] = [];

  if (layout.variant) {
    classes.push(`layout-${layout.variant}`);
  }

  if (layout.columns) {
    classes.push(`cols-${layout.columns}`);
  }

  if (layout.spacing) {
    classes.push(`spacing-${layout.spacing}`);
  }

  if (layout.alignment) {
    classes.push(`align-${layout.alignment}`);
  }

  return classes.join(' ');
};

// Enhanced Hero Section with theme-aware styling
const ThemedHeroSection: React.FC<{ data: any }> = ({ data }) => {
  const { currentTheme } = useThemeContext();
  const theme = useMuiTheme();

  const heroConfig = currentTheme?.layouts?.hero || {
    variant: 'full-screen',
    backgroundStyle: 'gradient',
    contentAlignment: 'center',
  };

  const resolveColorToken = (token?: string): string | undefined => {
    if (!token) return undefined;
    const trimmed = token.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('rgb')) return trimmed;
    const [section, shade] = trimmed.split('.') as [keyof typeof theme.palette, string | undefined];
    const paletteSection: any = (theme.palette as any)[section];
    if (!paletteSection) return undefined;
    if (shade && paletteSection[shade]) return paletteSection[shade];
    if (paletteSection.main) return paletteSection.main;
    return undefined;
  };

  const fromColor = resolveColorToken(data?.bg?.gradientFrom) || theme.palette.primary.main;
  const toColor = resolveColorToken(data?.bg?.gradientTo) || theme.palette.secondary.main;

  const getBackgroundStyle = () => {
    switch (heroConfig.backgroundStyle) {
      case 'image':
        return data.backgroundImage 
          ? { backgroundImage: `url(${data.backgroundImage})`, backgroundSize: 'cover', backgroundPosition: 'center' }
          : { background: `linear-gradient(135deg, ${fromColor} 0%, ${toColor} 100%)` };
      case 'pattern':
        return { 
          background: `linear-gradient(135deg, ${alpha(fromColor, 0.1)} 0%, ${alpha(toColor, 0.1)} 100%)`,
          backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.15) 1px, transparent 0)',
          backgroundSize: '20px 20px'
        };
      case 'solid':
        return { backgroundColor: fromColor };
      default: // gradient
        return { background: `linear-gradient(135deg, ${fromColor} 0%, ${toColor} 100%)` };
    }
  };

  const getContentAlignment = () => {
    switch (heroConfig.contentAlignment) {
      case 'left': return 'flex-start';
      case 'right': return 'flex-end';
      default: return 'center';
    }
  };

  const getVariantStyles = () => {
    switch (heroConfig.variant) {
      case 'minimal':
        return { minHeight: '40vh', py: 8 };
      case 'split':
        return { minHeight: '60vh', py: 6 };
      case 'card-based':
        return { minHeight: '50vh', py: 6 };
      default: // full-screen
        return { minHeight: '80vh', py: 12 };
    }
  };

  if (heroConfig.variant === 'card-based') {
    return (
      <Box 
        className="themed-hero-section"
        sx={{
          ...getBackgroundStyle(),
          ...getVariantStyles(),
          display: 'flex',
          alignItems: 'center',
          justifyContent: getContentAlignment(),
          position: 'relative',
        }}
        data-hero-variant={heroConfig.variant}
        data-hero-background={heroConfig.backgroundStyle}
      >
        <ThemedCard 
          variant="glass" 
          sx={{ 
            maxWidth: 600, 
            mx: 'auto',
            textAlign: heroConfig.contentAlignment,
          }}
        >
          <Box sx={{ p: 4 }}>
            <h1 className="hero-title">{data.title}</h1>
            <h2 className="hero-subtitle">{data.subtitle}</h2>
            <Box className="hero-buttons" sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: getContentAlignment() }}>
              {data.buttons?.map((button: any, index: number) => (
                button.variant === 'contained' ? (
                  <PrimaryButton
                    key={index}
                    href={button.href}
                    component="a"
                    target={button.external ? '_blank' : undefined}
                    rel={button.external ? 'noopener noreferrer' : undefined}
                  >
                    {button.label}
                    {button.external && <span className="icon">↗</span>}
                  </PrimaryButton>
                ) : (
                  <SecondaryButton
                    key={index}
                    href={button.href}
                    component="a"
                    target={button.external ? '_blank' : undefined}
                    rel={button.external ? 'noopener noreferrer' : undefined}
                  >
                    {button.label}
                    {button.external && <span className="icon">↗</span>}
                  </SecondaryButton>
                )
              ))}
            </Box>
          </Box>
        </ThemedCard>
      </Box>
    );
  }

  return (
    <Box 
      className="themed-hero-section"
      sx={{
        ...getBackgroundStyle(),
        ...getVariantStyles(),
        display: 'flex',
        alignItems: 'center',
        justifyContent: getContentAlignment(),
        position: 'relative',
      }}
      data-hero-variant={heroConfig.variant}
      data-hero-background={heroConfig.backgroundStyle}
    >
      <Box sx={{ 
        textAlign: heroConfig.contentAlignment,
        color: 'white',
        maxWidth: heroConfig.variant === 'split' ? '50%' : '800px',
        mx: heroConfig.contentAlignment === 'center' ? 'auto' : 0,
      }}>
        <h1 className="hero-title">{data.title}</h1>
        <h2 className="hero-subtitle">{data.subtitle}</h2>
        <Box className="hero-buttons" sx={{ mt: 3, display: 'flex', gap: 2, justifyContent: getContentAlignment() }}>
          {data.buttons?.map((button: any, index: number) => (
            button.variant === 'contained' ? (
              <PrimaryButton
                key={index}
                href={button.href}
                component="a"
                target={button.external ? '_blank' : undefined}
                rel={button.external ? 'noopener noreferrer' : undefined}
                variant="glass"
              >
                {button.label}
                {button.external && <span className="icon">↗</span>}
              </PrimaryButton>
            ) : (
              <SecondaryButton
                key={index}
                href={button.href}
                component="a"
                target={button.external ? '_blank' : undefined}
                rel={button.external ? 'noopener noreferrer' : undefined}
                variant="outlined"
              >
                {button.label}
                {button.external && <span className="icon">↗</span>}
              </SecondaryButton>
            )
          ))}
        </Box>
      </Box>
    </Box>
  );
};

// Enhanced Cards Grid Section with theme-aware cards
const ThemedCardsGridSection: React.FC<{ data: any; layout?: SectionData['layout'] }> = ({ data, layout }) => {
  const { currentTheme } = useThemeContext();
  
  const cardsConfig = currentTheme?.layouts?.cards || {
    variant: 'elevated',
    spacing: 'normal',
    columns: 3,
  };

  const columns = layout?.columns || cardsConfig.columns;
  const spacing = layout?.spacing || cardsConfig.spacing;

  return (
    <Box className="themed-cards-grid-section">
      <Box className="section-header" sx={{ textAlign: 'center', mb: 4 }}>
        <h2>{data.title}</h2>
        {data.subtitle && <p>{data.subtitle}</p>}
      </Box>
      
      <ThemedCardGrid columns={columns} spacing={spacing}>
        {data.items?.map((item: any, index: number) => (
          <ThemedCard 
            key={index} 
            variant={cardsConfig.variant}
            interactive
          >
            <Box sx={{ p: 3 }}>
              <Box className="pillar-icon" sx={{ mb: 2, fontSize: '2rem' }}>
                {item.icon || '📋'}
              </Box>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <Box className="pillar-features" sx={{ mt: 2 }}>
                {item.chips?.map((chip: string, chipIndex: number) => (
                  <Box
                    key={chipIndex}
                    component="span"
                    className="feature-chip"
                    sx={{
                      display: 'inline-block',
                      px: 1,
                      py: 0.5,
                      mr: 1,
                      mb: 1,
                      fontSize: '0.75rem',
                      backgroundColor: 'primary.50',
                      color: 'primary.main',
                      borderRadius: 1,
                    }}
                  >
                    {chip}
                  </Box>
                ))}
              </Box>
            </Box>
          </ThemedCard>
        ))}
      </ThemedCardGrid>
    </Box>
  );
};

// Main Themed Section Renderer
export const ThemedSectionRenderer: React.FC<SectionRendererProps> = ({ section }) => {
  const { kind, data, layout } = section;

  const renderSection = () => {
    switch (kind) {
      case 'hero':
        return <ThemedHeroSection data={data} />;
      case 'cardsGrid':
        return <ThemedCardsGridSection data={data} layout={layout} />;
      // Add more themed sections as needed
      default:
        // Fallback to original section renderer for unsupported types
        return (
          <Box className="unknown-themed-section">
            <h3>Themed Section: {kind}</h3>
            <pre>{JSON.stringify(data, null, 2)}</pre>
          </Box>
        );
    }
  };

  return (
    <ThemedLayoutWrapper section={section}>
      {renderSection()}
    </ThemedLayoutWrapper>
  );
};
