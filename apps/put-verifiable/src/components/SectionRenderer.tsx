import React from 'react';
import { useTheme as useMuiTheme } from '@mui/material/styles';
import {
  Box,
  Container,
  Typography,
  Button,
  Card,
  CardContent,
  Grid,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Chip,
  Paper,
  Stepper,
  Step,
  StepLabel,
  StepContent,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import './SectionRenderer.css';
import { ThemeDialer } from './ThemeDialer';
import C2PAVerifier from './C2PAVerifier';
import { ImageWithCredentials } from './ImageWithCredentials';
import { ContentUploadWidget } from './widgets/ContentUploadWidget';
// Removed accessible theme hook; use MUI theme palette directly

export interface SectionData {
  kind: string;
  data: any;
  layout?: {
    variant?: string;
    columns?: number;
    spacing?: 'compact' | 'normal' | 'spacious';
    alignment?: 'left' | 'center' | 'right';
    maxWidth?: string;
    background?: {
      type?: 'solid' | 'gradient' | 'pattern';
      color?: string;
      gradientFrom?: string;
      gradientTo?: string;
      pattern?: string;
    };
    padding?: 'none' | 'small' | 'medium' | 'large';
    margin?: 'none' | 'small' | 'medium' | 'large';
  };
  style?: {
    className?: string;
    customCSS?: string;
  };
}

export interface SectionRendererProps {
  section: SectionData;
}

// Layout utility functions
const getLayoutStyles = (layout?: SectionData['layout']): React.CSSProperties => {
  if (!layout) return {};

  const styles: React.CSSProperties = {};

  // Spacing
  const spacingMap = {
    compact: '2rem 1rem',
    normal: '4rem 2rem', 
    spacious: '6rem 3rem'
  };
  styles.padding = spacingMap[layout.spacing || 'normal'];

  // Margin
  const marginMap = {
    none: '0',
    small: '1rem 0',
    medium: '2rem 0',
    large: '4rem 0'
  };
  styles.margin = marginMap[layout.margin || 'medium'];

  // Alignment
  if (layout.alignment) {
    styles.textAlign = layout.alignment;
  }

  // Max width
  if (layout.maxWidth) {
    styles.maxWidth = layout.maxWidth;
    styles.marginLeft = 'auto';
    styles.marginRight = 'auto';
  }

  // Background
  if (layout.background) {
    const { type, color, gradientFrom, gradientTo, pattern } = layout.background;
    
    if (type === 'solid' && color) {
      styles.background = color;
    } else if (type === 'gradient' && gradientFrom && gradientTo) {
      styles.background = `linear-gradient(135deg, ${gradientFrom} 0%, ${gradientTo} 100%)`;
    } else if (type === 'pattern' && pattern) {
      styles.background = pattern;
    }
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

// Hero Section Component
const HeroSection: React.FC<{ data: any }> = ({ data }) => {
  const theme = useMuiTheme();

  const resolveColorToken = (token?: string): string | undefined => {
    if (!token) return undefined;
    // If token looks like a hex or rgb/rgba, return as-is
    const trimmed = token.trim();
    if (trimmed.startsWith('#') || trimmed.startsWith('rgb')) return trimmed;
    // Resolve palette tokens like "primary.main" or "secondary.light"
    const [section, shade] = trimmed.split('.') as [keyof typeof theme.palette, string | undefined];
    const paletteSection: any = (theme.palette as any)[section];
    if (!paletteSection) return undefined;
    if (shade && paletteSection[shade]) return paletteSection[shade];
    if (paletteSection.main) return paletteSection.main;
    return undefined;
  };

  const fromColor = resolveColorToken(data?.bg?.gradientFrom) || theme.palette.primary.main;
  const toColor = resolveColorToken(data?.bg?.gradientTo) || theme.palette.secondary.main;

  const backgroundStyle = {
    background: `linear-gradient(135deg, ${fromColor} 0%, ${toColor} 100%)`,
  } as React.CSSProperties;

  return (
    <Box
      component="section"
      sx={{
        position: 'relative',
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...backgroundStyle,
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'url("data:image/svg+xml,%3Csvg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"%3E%3Cg fill="none" fill-rule="evenodd"%3E%3Cg fill="%23ffffff" fill-opacity="0.1"%3E%3Ccircle cx="30" cy="30" r="2"/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")',
          opacity: 0.3,
        }}
      />
      <Container maxWidth="lg" sx={{ position: 'relative', zIndex: 1 }}>
        <Box
          sx={{
            textAlign: 'center',
            color: 'white',
            py: 8,
          }}
        >
          <Typography
            variant="h1"
            component="h1"
            sx={{
              fontSize: { xs: '2.5rem', md: '4rem' },
              fontWeight: 'bold',
              mb: 2,
              textShadow: '2px 2px 4px rgba(0,0,0,0.3)',
            }}
          >
            {data.title}
          </Typography>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontSize: { xs: '1.25rem', md: '1.5rem' },
              fontWeight: 400,
              mb: 4,
              opacity: 0.9,
              textShadow: '1px 1px 2px rgba(0,0,0,0.3)',
            }}
          >
            {data.subtitle}
          </Typography>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            {data.buttons?.map((button: any, index: number) => (
              <Button
                key={index}
                variant={button.variant === 'contained' ? 'contained' : 'outlined'}
                size="large"
                href={button.href}
                target={button.external ? '_blank' : undefined}
                rel={button.external ? 'noopener noreferrer' : undefined}
                sx={{
                  color: button.variant === 'contained' ? 'white' : 'white',
                  borderColor: 'white',
                  backgroundColor: button.variant === 'contained' ? 'rgba(255,255,255,0.2)' : 'transparent',
                  '&:hover': {
                    backgroundColor: button.variant === 'contained' ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)',
                    borderColor: 'white',
                  },
                  textTransform: 'none',
                  px: 4,
                  py: 1.5,
                }}
              >
                {button.label}
                {button.external && (
                  <Box component="span" sx={{ ml: 1 }}>
                    ↗
                  </Box>
                )}
              </Button>
            ))}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

// Stats Section Component
const StatsSection: React.FC<{ data: any }> = ({ data }) => {
  return (
    <Box
      sx={{
        display: 'flex',
        justifyContent: 'center',
        gap: 4,
        flexWrap: 'wrap',
        py: 4,
      }}
    >
      {data.items?.map((stat: any, index: number) => (
        <Card
          key={index}
          sx={{
            minWidth: 200,
            textAlign: 'center',
            p: 3,
            backgroundColor: 'background.paper',
            boxShadow: 2,
          }}
        >
          <CardContent>
            <Typography
              variant="h3"
              component="div"
              sx={{
                fontSize: '2.5rem',
                fontWeight: 'bold',
                color: 'primary.main',
                mb: 1,
              }}
            >
              {stat.value}
            </Typography>
            <Typography
              variant="h6"
              component="div"
              sx={{
                fontWeight: 600,
                color: 'text.primary',
                mb: 0.5,
              }}
            >
              {stat.label}
            </Typography>
            {stat.subtext && (
              <Typography
                variant="body2"
                sx={{
                  color: 'text.secondary',
                }}
              >
                {stat.subtext}
              </Typography>
            )}
          </CardContent>
        </Card>
      ))}
    </Box>
  );
};

// Cards Grid Section Component
const CardsGridSection: React.FC<{ data: any }> = ({ data }) => {
  return (
    <Box component="section" sx={{ py: 8 }}>
      <Container maxWidth="lg">
        <Box sx={{ textAlign: 'center', mb: 6 }}>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 'bold',
              mb: 2,
              color: 'text.primary',
            }}
          >
            {data.title}
          </Typography>
          {data.subtitle && (
            <Typography
              variant="h6"
              sx={{
                color: 'text.secondary',
                maxWidth: '600px',
                mx: 'auto',
              }}
            >
              {data.subtitle}
            </Typography>
          )}
        </Box>
        <Grid container spacing={4}>
          {data.items?.map((item: any, index: number) => (
            <Grid item xs={12} md={6} lg={4} key={index}>
              <Card
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  p: 3,
                  textAlign: 'center',
                  transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 4,
                  },
                }}
              >
                <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                  <Box
                    sx={{
                      fontSize: '3rem',
                      mb: 2,
                      display: 'flex',
                      justifyContent: 'center',
                    }}
                  >
                    {item.icon || '📋'}
                  </Box>
                  <Typography
                    variant="h5"
                    component="h3"
                    sx={{
                      fontWeight: 600,
                      mb: 2,
                      color: 'text.primary',
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Typography
                    variant="body1"
                    sx={{
                      color: 'text.secondary',
                      mb: 3,
                      flexGrow: 1,
                    }}
                  >
                    {item.description}
                  </Typography>
                  {item.chips && (
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 1,
                        justifyContent: 'center',
                      }}
                    >
                      {item.chips.map((chip: string, chipIndex: number) => (
                        <Chip
                          key={chipIndex}
                          label={chip}
                          size="small"
                          sx={{
                            backgroundColor: 'primary.light',
                            color: 'primary.contrastText',
                          }}
                        />
                      ))}
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

// Mission Section Component
const MissionSection: React.FC<{ data: any }> = ({ data }) => {
  const theme = useMuiTheme();
  
  return (
    <Box 
      component="section"
      sx={{
        py: 8,
        backgroundColor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Container maxWidth="lg">
        <Typography
          variant="h2"
          component="h2"
          sx={{ 
            fontSize: { xs: '1.75rem', md: '2rem' },
            fontWeight: 'bold',
            mb: 6,
            textAlign: 'center',
            color: 'text.primary',
          }}
        >
          {data.title}
        </Typography>
        <Grid container spacing={4}>
          {data.items?.map((item: any, index: number) => (
            <Grid item xs={12} md={6} lg={4} key={index}>
              <Card
                sx={{
                  height: '100%',
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'background.paper',
                  border: `1px solid ${theme.palette.divider}`,
                  transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-2px)',
                    boxShadow: 3,
                  },
                }}
              >
                <CardContent>
                  <Box
                    sx={{
                      fontSize: '2.5rem',
                      mb: 2,
                      display: 'flex',
                      justifyContent: 'center',
                    }}
                  >
                    {item.icon}
                  </Box>
                  <Typography
                    variant="h5"
                    component="h3"
                    sx={{ 
                      fontSize: '1.25rem',
                      fontWeight: 600,
                      mb: 2,
                      color: 'text.primary',
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Typography
                    variant="body1"
                    sx={{ 
                      color: 'text.secondary',
                      lineHeight: 1.6,
                    }}
                  >
                    {item.description}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
        {data.cta && (
          <Box sx={{ textAlign: 'center', mt: 6 }}>
            <Button
              variant={data.cta.variant === 'contained' ? 'contained' : 'outlined'}
              size="large"
              href={data.cta.href}
              sx={{
                px: 4,
                py: 1.5,
                textTransform: 'none',
              }}
            >
              {data.cta.label}
            </Button>
          </Box>
        )}
      </Container>
    </Box>
  );
};

// Features Grid Section Component
const FeaturesGridSection: React.FC<{ data: any; layout?: SectionData['layout'] }> = ({ data, layout }) => {
  const getIconComponent = (iconName: string) => {
    // Map icon names to actual icon components or emojis
    const iconMap: Record<string, string> = {
      'Security': '🔒',
      'PublicOutlined': '🌐',
      'GroupsOutlined': '👥',
      'VerifiedUserOutlined': '✅',
      'CodeOutlined': '💻',
      'TypeSpecimenOutlined': '📝',
      'SecurityOutlined': '🛡️',
    };
    return iconMap[iconName] || '📋';
  };

  const getChipColor = (color: string) => {
    const colorMap: Record<string, string> = {
      'primary': 'primary',
      'secondary': 'secondary',
      'success': 'success',
      'warning': 'warning',
      'info': 'info',
    };
    return colorMap[color] || 'primary';
  };

  const columns = layout?.columns || 3;
  const gridSize = columns === 1 ? 12 : columns === 2 ? 6 : 4;

  return (
    <Box component="section" sx={{ py: 8 }}>
      <Container maxWidth="lg">
        <Box sx={{ textAlign: 'center', mb: 6 }}>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 'bold',
              mb: 2,
              color: 'text.primary',
            }}
          >
            {data.title}
          </Typography>
          {data.subtitle && (
            <Typography
              variant="h6"
              sx={{
                color: 'text.secondary',
                maxWidth: '600px',
                mx: 'auto',
              }}
            >
              {data.subtitle}
            </Typography>
          )}
        </Box>
        <Grid container spacing={4}>
          {data.items?.map((item: any, index: number) => (
            <Grid item xs={12} md={gridSize} key={index}>
              <Card
                sx={{
                  height: '100%',
                  p: 3,
                  textAlign: 'center',
                  transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 4,
                  },
                }}
              >
                <CardContent sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <Box
                    sx={{
                      fontSize: '3rem',
                      mb: 2,
                      display: 'flex',
                      justifyContent: 'center',
                    }}
                  >
                    {getIconComponent(item.icon)}
                  </Box>
                  <Typography
                    variant="h5"
                    component="h3"
                    sx={{
                      fontWeight: 600,
                      mb: 2,
                      color: 'text.primary',
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Typography
                    variant="body1"
                    sx={{
                      color: 'text.secondary',
                      mb: 3,
                      flexGrow: 1,
                    }}
                  >
                    {item.description}
                  </Typography>
                  {item.benefits && (
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 1,
                        justifyContent: 'center',
                      }}
                    >
                      {item.benefits.map((benefit: string, benefitIndex: number) => (
                        <Chip
                          key={benefitIndex}
                          label={benefit}
                          size="small"
                          color={getChipColor(item.color) as any}
                          variant="outlined"
                        />
                      ))}
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

// Accordion Section Component
const AccordionSection: React.FC<{ data: any }> = ({ data }) => {
  const [expandedItems, setExpandedItems] = React.useState<Set<number>>(new Set());

  const toggleItem = (index: number) => {
    const newExpanded = new Set(expandedItems);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedItems(newExpanded);
  };

  return (
    <Box component="section" sx={{ py: 8 }}>
      <Container maxWidth="lg">
        <Box sx={{ maxWidth: 800, mx: 'auto' }}>
          {data.items?.map((item: any, index: number) => (
            <Accordion
              key={index}
              expanded={expandedItems.has(index)}
              onChange={() => toggleItem(index)}
              sx={{
                mb: 2,
                '&:before': {
                  display: 'none',
                },
                boxShadow: 2,
                borderRadius: 2,
                '&.Mui-expanded': {
                  margin: '0 0 16px 0',
                },
              }}
            >
              <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                  '& .MuiAccordionSummary-content': {
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                  },
                }}
              >
                <Typography
                  variant="h5"
                  component="h3"
                  sx={{
                    fontWeight: 600,
                    mb: 1,
                    color: 'text.primary',
                  }}
                >
                  {item.title}
                </Typography>
                <Typography
                  variant="body1"
                  sx={{
                    color: 'text.secondary',
                    fontSize: '0.95rem',
                  }}
                >
                  {item.description}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                <Grid container spacing={2}>
                  {item.cards?.map((card: any, cardIndex: number) => (
                    <Grid item xs={12} sm={6} key={cardIndex}>
                      <Card
                        sx={{
                          p: 2,
                          backgroundColor: 'background.paper',
                          border: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <CardContent sx={{ p: 0 }}>
                          <Typography
                            variant="h6"
                            component="h4"
                            sx={{
                              fontWeight: 600,
                              mb: 1,
                              color: 'text.primary',
                            }}
                          >
                            {card.title}
                          </Typography>
                          <Typography
                            variant="body2"
                            sx={{
                              color: 'text.secondary',
                            }}
                          >
                            {card.subtitle}
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </AccordionDetails>
            </Accordion>
          ))}
        </Box>
      </Container>
    </Box>
  );
};

// Code Steps Section Component
const CodeStepsSection: React.FC<{ data: any }> = ({ data }) => {
  const theme = useMuiTheme();
  
  return (
    <Box 
      component="section"
      sx={{
        py: 8,
        backgroundColor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Container maxWidth="lg">
        <Grid container spacing={4}>
          {data.items?.map((item: any, index: number) => (
            <Grid item xs={12} key={index}>
              <Card
                sx={{
                  backgroundColor: 'background.paper',
                  color: 'text.primary',
                  p: 3,
                }}
              >
                <CardContent>
                  <Typography
                    variant="h5"
                    component="h3"
                    sx={{ 
                      fontSize: '1.25rem',
                      fontWeight: 600,
                      mb: 2,
                      color: 'text.primary',
                    }}
                  >
                    {item.title}
                  </Typography>
                  <Paper
                    sx={{
                      backgroundColor: 'action.hover',
                      border: `1px solid ${theme.palette.divider}`,
                      p: 2,
                      overflow: 'auto',
                    }}
                  >
                    <Box
                      component="pre"
                      sx={{
                        margin: 0,
                        fontFamily: 'monospace',
                        fontSize: '0.875rem',
                        lineHeight: 1.5,
                        color: 'text.primary',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      <Box component="code">
                        {item.code}
                      </Box>
                    </Box>
                  </Paper>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

// Chips Panel Section Component
const ChipsPanelSection: React.FC<{ data: any }> = ({ data }) => {
  
  return (
    <Box 
      component="section"
      sx={{
        py: 8,
        backgroundColor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 2,
            justifyContent: 'center',
          }}
        >
          {data.items?.map((item: any, index: number) => (
            <Chip
              key={index}
              label={item.label}
              sx={{
                backgroundColor: 'primary.light',
                color: 'primary.contrastText',
                borderColor: 'primary.main',
                border: '1px solid',
                fontSize: '0.875rem',
                height: 32,
                '&:hover': {
                  backgroundColor: 'primary.main',
                },
              }}
            />
          ))}
        </Box>
      </Container>
    </Box>
  );
};

// CTA Section Component
const CTASection: React.FC<{ data: any }> = ({ data }) => {
  const theme = useMuiTheme();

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
  const backgroundStyle = { background: `linear-gradient(135deg, ${fromColor} 0%, ${toColor} 100%)` } as React.CSSProperties;

  return (
    <Box 
      component="section" 
      sx={{
        py: 8,
        ...backgroundStyle,
        color: 'white',
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            textAlign: 'center',
            py: 4,
          }}
        >
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontSize: { xs: '2rem', md: '2.5rem' },
              fontWeight: 'bold',
              mb: 2,
              color: 'white',
              textShadow: '2px 2px 4px rgba(0,0,0,0.3)',
            }}
          >
            {data.title}
          </Typography>
          {data.subtitle && (
            <Typography
              variant="h6"
              sx={{
                mb: 4,
                color: 'white',
                opacity: 0.9,
                textShadow: '1px 1px 2px rgba(0,0,0,0.3)',
                maxWidth: '600px',
                mx: 'auto',
              }}
            >
              {data.subtitle}
            </Typography>
          )}
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            {data.primary && (
              <Button
                variant={data.primary.variant === 'contained' ? 'contained' : 'outlined'}
                size="large"
                href={data.primary.href}
                target={data.primary.external ? '_blank' : undefined}
                rel={data.primary.external ? 'noopener noreferrer' : undefined}
                sx={{
                  color: 'white',
                  borderColor: 'white',
                  backgroundColor: data.primary.variant === 'contained' ? 'rgba(255,255,255,0.2)' : 'transparent',
                  '&:hover': {
                    backgroundColor: data.primary.variant === 'contained' ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)',
                    borderColor: 'white',
                  },
                  textTransform: 'none',
                  px: 4,
                  py: 1.5,
                }}
              >
                {data.primary.label}
                {data.primary.external && (
                  <Box component="span" sx={{ ml: 1 }}>
                    ↗
                  </Box>
                )}
              </Button>
            )}
            {data.secondary && (
              <Button
                variant={data.secondary.variant === 'contained' ? 'contained' : 'outlined'}
                size="large"
                href={data.secondary.href}
                target={data.secondary.external ? '_blank' : undefined}
                rel={data.secondary.external ? 'noopener noreferrer' : undefined}
                sx={{
                  color: 'white',
                  borderColor: 'white',
                  backgroundColor: data.secondary.variant === 'contained' ? 'rgba(255,255,255,0.2)' : 'transparent',
                  '&:hover': {
                    backgroundColor: data.secondary.variant === 'contained' ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.1)',
                    borderColor: 'white',
                  },
                  textTransform: 'none',
                  px: 4,
                  py: 1.5,
                }}
              >
                {data.secondary.label}
                {data.secondary.external && (
                  <Box component="span" sx={{ ml: 1 }}>
                    ↗
                  </Box>
                )}
              </Button>
            )}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};

// Steps Vertical Section Component
const StepsVerticalSection: React.FC<{ data: any }> = ({ data }) => {
  const theme = useMuiTheme();
  
  return (
    <Box 
      component="section"
      sx={{
        py: 8,
        backgroundColor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Container maxWidth="lg">
        <Stepper orientation="vertical" sx={{ maxWidth: 600, mx: 'auto' }}>
          {data.items?.map((item: any, index: number) => (
            <Step key={index} active>
              <StepLabel
                sx={{
                  '& .MuiStepLabel-label': {
                    fontSize: '1.25rem',
                    fontWeight: 600,
                    color: 'text.primary',
                  },
                }}
              >
                {item.label}
              </StepLabel>
              <StepContent>
                <Card
                  sx={{
                    mt: 1,
                    backgroundColor: 'background.paper',
                    border: `1px solid ${theme.palette.primary.main}`,
                    p: 2,
                  }}
                >
                  <CardContent sx={{ p: 0 }}>
                    <Typography
                      variant="body1"
                      sx={{ 
                        color: 'text.secondary',
                        lineHeight: 1.6,
                      }}
                    >
                      {item.description}
                    </Typography>
                  </CardContent>
                </Card>
              </StepContent>
            </Step>
          ))}
        </Stepper>
      </Container>
    </Box>
  );
};

// Theme Dialer Section Component
const ThemeDialerSection: React.FC<{ data: any }> = ({ data }) => {
  return (
    <Box component="section" sx={{ py: 8 }}>
      <Container maxWidth="lg">
        <ThemeDialer 
          onThemeChange={data.onThemeChange}
          showPreview={data.showPreview}
        />
      </Container>
    </Box>
  );
};

// Labeled Chips Groups Section Component
const LabeledChipsGroupsSection: React.FC<{ data: any; layout?: SectionData['layout'] }> = ({ data, layout }) => {
  const columns = layout?.columns || 2;
  const gridSize = columns === 1 ? 12 : columns === 2 ? 6 : 4;

  return (
    <Box component="section" sx={{ py: 8 }}>
      <Container maxWidth="lg">
        {data.title && (
          <Box sx={{ textAlign: 'center', mb: 6 }}>
            <Typography
              variant="h2"
              component="h2"
              sx={{
                fontSize: { xs: '2rem', md: '2.5rem' },
                fontWeight: 'bold',
                mb: 2,
                color: 'text.primary',
              }}
            >
              {data.title}
            </Typography>
            {data.subtitle && (
              <Typography
                variant="h6"
                sx={{
                  color: 'text.secondary',
                  maxWidth: '600px',
                  mx: 'auto',
                }}
              >
                {data.subtitle}
              </Typography>
            )}
          </Box>
        )}
        <Grid container spacing={4}>
          {data.groups?.map((group: any, index: number) => (
            <Grid item xs={12} md={gridSize} key={index}>
              <Card
                sx={{
                  height: '100%',
                  p: 3,
                  backgroundColor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <CardContent sx={{ p: 0 }}>
                  <Box sx={{ mb: 2 }}>
                    <Typography
                      variant="h5"
                      component="h3"
                      sx={{
                        fontWeight: 600,
                        mb: 1,
                        color: 'text.primary',
                      }}
                    >
                      {group.title}
                    </Typography>
                    {group.description && (
                      <Typography
                        variant="body2"
                        sx={{
                          color: 'text.secondary',
                          mb: 2,
                        }}
                      >
                        {group.description}
                      </Typography>
                    )}
                  </Box>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 1,
                    }}
                  >
                    {group.chips?.map((chip: string, chipIndex: number) => (
                      <Chip
                        key={chipIndex}
                        label={chip}
                        size="small"
                        variant="outlined"
                        sx={{
                          backgroundColor: 'action.hover',
                          borderColor: 'primary.main',
                          color: 'text.primary',
                        }}
                      />
                    ))}
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

// Showcase Section Component (visual highlight section) - UPDATED WITH CONTENT CREDENTIALS AND ACCESSIBLE COLORS
const ShowcaseSection: React.FC<{ data: any; layout?: SectionData['layout'] }> = ({ data, layout }) => {
  const theme = useMuiTheme();
  
  const columns = layout?.columns || 1;
  const gridSize = columns === 1 ? 12 : columns === 2 ? 6 : 4;

  return (
    <Box 
      component="section"
      sx={{
        py: 8,
        backgroundColor: 'background.default',
        color: 'text.primary',
      }}
    >
      <Container maxWidth="lg">
        {data.title && (
          <Box sx={{ textAlign: 'center', mb: 6 }}>
            <Typography
              variant="h2"
              component="h2"
              sx={{ 
                fontSize: { xs: '2rem', md: '2.5rem' },
                fontWeight: 'bold',
                mb: 2,
                color: 'text.primary',
              }}
            >
              {data.title}
            </Typography>
            {data.subtitle && (
              <Typography
                variant="h6"
                sx={{ 
                  fontSize: '1.125rem',
                  color: 'text.secondary',
                  mb: 3,
                  maxWidth: '600px',
                  mx: 'auto',
                }}
              >
                {data.subtitle}
              </Typography>
            )}
          </Box>
        )}
        <Grid container spacing={4}>
          {data.items?.map((item: any, index: number) => (
            <Grid item xs={12} md={gridSize} key={index}>
              <Card
                sx={{
                  height: '100%',
                  backgroundColor: 'background.paper',
                  color: 'text.primary',
                  border: `1px solid ${theme.palette.divider}`,
                  transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 4,
                  },
                }}
              >
                {item.image && (
                  <Box sx={{ p: 2, pb: 0 }}>
                    <ImageWithCredentials
                      src={item.image}
                      alt={item.title}
                      credentialId={`cc-showcase-${index}`}
                      sx={{ 
                        borderRadius: 1,
                        width: '100%',
                        height: 'auto',
                      }}
                    />
                  </Box>
                )}
                <CardContent sx={{ p: 3 }}>
                  <Typography
                    variant="h5"
                    component="h3"
                    sx={{ 
                      fontSize: '1.5rem',
                      fontWeight: 600,
                      mb: 1,
                      color: 'text.primary',
                    }}
                  >
                    {item.title}
                  </Typography>
                  {item.subtitle && (
                    <Typography
                      variant="h6"
                      component="h4"
                      sx={{ 
                        fontSize: '1.125rem',
                        fontWeight: 500,
                        mb: 1,
                        color: 'text.secondary',
                      }}
                    >
                      {item.subtitle}
                    </Typography>
                  )}
                  <Typography
                    variant="body1"
                    sx={{ 
                      mb: 2,
                      color: 'text.secondary',
                      lineHeight: 1.6,
                    }}
                  >
                    {item.description}
                  </Typography>
                  {item.features && (
                    <Box sx={{ mb: 2 }}>
                      {item.features.map((feature: string, featureIndex: number) => (
                        <Chip
                          key={featureIndex}
                          label={`✓ ${feature}`}
                          size="small"
                          sx={{
                            mr: 1,
                            mb: 1,
                            color: 'success.main',
                            backgroundColor: 'action.hover',
                            border: '1px solid',
                            borderColor: 'success.main',
                          }}
                        />
                      ))}
                    </Box>
                  )}
                  {item.action && (
                    <Box>
                      <Button
                        variant={item.action.variant === 'contained' ? 'contained' : 'outlined'}
                        size="medium"
                        href={item.action.href}
                        target={item.action.external ? '_blank' : undefined}
                        rel={item.action.external ? 'noopener noreferrer' : undefined}
                        sx={{
                          textTransform: 'none',
                          px: 3,
                          py: 1,
                        }}
                      >
                        {item.action.label}
                        {item.action.external && (
                          <Box component="span" sx={{ ml: 1 }}>
                            ↗
                          </Box>
                        )}
                      </Button>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      </Container>
    </Box>
  );
};

// Layout wrapper component
const LayoutWrapper: React.FC<{ section: SectionData; children: React.ReactNode }> = ({ 
  section, 
  children 
}) => {
  const { layout, style } = section;
  
  // Generate layout styles and classes
  const layoutStyles = getLayoutStyles(layout);
  const layoutClasses = getLayoutClasses(layout);
  const customClasses = style?.className || '';
  const combinedClasses = `section-${section.kind} ${layoutClasses} ${customClasses}`.trim();

  // Custom CSS injection
  const customCSS = style?.customCSS;

  return (
    <div className={combinedClasses} style={layoutStyles}>
      {customCSS && (
        <style>
          {`.section-${section.kind} { ${customCSS} }`}
        </style>
      )}
      {children}
    </div>
  );
};

// Main Section Renderer
export const SectionRenderer: React.FC<SectionRendererProps> = ({ section }) => {
  const { kind, data, layout } = section;

  const renderWidget = () => {
    const pluginRef: string | undefined = data?.pluginRef;
    if (!pluginRef) return null;
    switch (pluginRef) {
      case 'openv:widget:c2pa-verifier':
        return <C2PAVerifier accept={data?.props?.accept} />;
      case 'openv:widget:content-upload':
        return <ContentUploadWidget {...data?.props} />;
      default:
        console.warn(`Unknown widget pluginRef: ${pluginRef}`);
        return (
          <div className="unknown-section">
            <h3>Unknown Widget: {pluginRef}</h3>
            <pre>{JSON.stringify(data, null, 2)}</pre>
          </div>
        );
    }
  };

  const renderSection = () => {
    switch (kind) {
      case 'hero':
        return <HeroSection data={data} />;
      case 'stats':
        return <StatsSection data={data} />;
      case 'cardsGrid':
        return <CardsGridSection data={data} />;
      case 'mission':
        return <MissionSection data={data} />;
      case 'featuresGrid':
        return <FeaturesGridSection data={data} layout={layout} />;
      case 'accordion':
        return <AccordionSection data={data} />;
      case 'codeSteps':
        return <CodeStepsSection data={data} />;
      case 'chipsPanel':
        return <ChipsPanelSection data={data} />;
      case 'cta':
        return <CTASection data={data} />;
      case 'stepsVertical':
        return <StepsVerticalSection data={data} />;
      case 'themeDialer':
        return <ThemeDialerSection data={data} />;
      case 'showcase':
        return <ShowcaseSection data={data} layout={layout} />;
      case 'labeledChipsGroups':
        return <LabeledChipsGroupsSection data={data} layout={layout} />;
      case 'widget':
        return renderWidget();
      default:
        console.warn(`Unknown section kind: ${kind}`);
        return (
          <div className="unknown-section">
            <h3>Unknown Section: {kind}</h3>
            <pre>{JSON.stringify(data, null, 2)}</pre>
          </div>
        );
    }
  };

  return (
    <LayoutWrapper section={section}>
      {renderSection()}
    </LayoutWrapper>
  );
};

// Main Content Renderer for structured content
export interface StructuredContentRendererProps {
  content: any;
}

export const StructuredContentRenderer: React.FC<StructuredContentRendererProps> = ({ content }) => {
  if (!content || !content.sections) {
    return <div>No content sections found</div>;
  }

  return (
    <div className="structured-content">
      {content.sections.map((section: SectionData, index: number) => (
        <SectionRenderer key={index} section={section} />
      ))}
    </div>
  );
};
