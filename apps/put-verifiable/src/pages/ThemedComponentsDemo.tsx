import React from 'react';
import { Box, Typography, Divider, Grid } from '@mui/material';
import {
  PrimaryButton,
  SecondaryButton,
  ThemedButtonGroup,
  ThemedCard,
  ThemedCardGrid,
  FeatureCard,
  StatCard,
  ThemedSectionRenderer,
} from '../components/themed';
import {
  Code as CodeIcon,
  Palette as PaletteIcon,
  Speed as SpeedIcon,
  Security as SecurityIcon,
} from '@mui/icons-material';

const ThemedComponentsDemo: React.FC = () => {
  // Sample data for section renderer
  const heroData = {
    title: "Themed Components Demo",
    subtitle: "Experience how different themes transform the same components",
    buttons: [
      { label: "Primary Action", variant: "contained", href: "#buttons" },
      { label: "Secondary Action", variant: "outlined", href: "#cards" }
    ],
    bg: {
      gradientFrom: "primary.main",
      gradientTo: "secondary.main"
    }
  };

  const cardsData = {
    title: "Feature Cards",
    subtitle: "Cards adapt their styling based on the current theme",
    items: [
      {
        title: "Theme-Aware Styling",
        description: "Components automatically adapt their appearance based on theme configuration",
        icon: "🎨",
        chips: ["Dynamic", "Responsive", "Accessible"]
      },
      {
        title: "Multiple Variants",
        description: "Each component supports multiple visual variants for different use cases",
        icon: "🔧",
        chips: ["Flexible", "Customizable", "Consistent"]
      },
      {
        title: "Seamless Integration",
        description: "Works perfectly with existing Material-UI components and themes",
        icon: "⚡",
        chips: ["Compatible", "Fast", "Reliable"]
      }
    ]
  };

  const heroSection = {
    kind: 'hero',
    data: heroData,
    layout: {
      variant: 'hero',
      spacing: 'large',
      alignment: 'center'
    }
  };

  const cardsSection = {
    kind: 'cardsGrid',
    data: cardsData,
    layout: {
      variant: 'grid',
      columns: 3,
      spacing: 'normal',
      alignment: 'center'
    }
  };

  return (
    <Box>
      {/* Hero Section */}
      <ThemedSectionRenderer section={heroSection} />

      {/* Button Components Section */}
      <Box id="buttons" sx={{ py: 6 }}>
        <Typography variant="h4" component="h2" gutterBottom align="center">
          Themed Buttons
        </Typography>
        <Typography variant="body1" color="text.secondary" align="center" sx={{ mb: 4, maxWidth: 600, mx: 'auto' }}>
          Buttons automatically adapt their styling based on theme configuration.
          Try switching themes to see different variants in action.
        </Typography>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 800, mx: 'auto' }}>
          <Box>
            <Typography variant="h6" gutterBottom>Single Buttons</Typography>
            <ThemedButtonGroup spacing="normal">
              <PrimaryButton>Primary Button</PrimaryButton>
              <SecondaryButton>Secondary Button</SecondaryButton>
              <PrimaryButton variant="gradient">Gradient Button</PrimaryButton>
              <SecondaryButton variant="glass">Glass Button</SecondaryButton>
            </ThemedButtonGroup>
          </Box>

          <Box>
            <Typography variant="h6" gutterBottom>Button Sizes</Typography>
            <ThemedButtonGroup spacing="normal">
              <PrimaryButton size="small">Small</PrimaryButton>
              <PrimaryButton size="medium">Medium</PrimaryButton>
              <PrimaryButton size="large">Large</PrimaryButton>
            </ThemedButtonGroup>
          </Box>
        </Box>
      </Box>

      <Divider />

      {/* Card Components Section */}
      <Box id="cards" sx={{ py: 6 }}>
        <Typography variant="h4" component="h2" gutterBottom align="center">
          Themed Cards
        </Typography>
        <Typography variant="body1" color="text.secondary" align="center" sx={{ mb: 4, maxWidth: 600, mx: 'auto' }}>
          Cards support multiple variants and automatically adapt to theme settings.
        </Typography>

        <Box sx={{ mb: 6 }}>
          <Typography variant="h6" gutterBottom>Card Variants</Typography>
          <ThemedCardGrid columns={4} spacing="normal">
            <ThemedCard variant="elevation">
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Elevation</Typography>
                <Typography variant="body2" color="text.secondary">
                  Standard elevated card with shadow
                </Typography>
              </Box>
            </ThemedCard>
            <ThemedCard variant="outlined">
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Outlined</Typography>
                <Typography variant="body2" color="text.secondary">
                  Clean outlined card style
                </Typography>
              </Box>
            </ThemedCard>
            <ThemedCard variant="glass">
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Glass</Typography>
                <Typography variant="body2" color="text.secondary">
                  Modern glass morphism effect
                </Typography>
              </Box>
            </ThemedCard>
            <ThemedCard variant="gradient">
              <Box sx={{ p: 2 }}>
                <Typography variant="h6">Gradient</Typography>
                <Typography variant="body2" color="text.secondary">
                  Subtle gradient background
                </Typography>
              </Box>
            </ThemedCard>
          </ThemedCardGrid>
        </Box>

        <Box sx={{ mb: 6 }}>
          <Typography variant="h6" gutterBottom>Feature Cards</Typography>
          <ThemedCardGrid columns={2} spacing="normal">
            <FeatureCard
              title="Theme Integration"
              description="Seamlessly integrates with your theme configuration to provide consistent styling across all components."
              icon={<PaletteIcon />}
              action={<PrimaryButton size="small">Learn More</PrimaryButton>}
            />
            <FeatureCard
              title="Performance Optimized"
              description="Built with performance in mind, using efficient styling techniques and minimal re-renders."
              icon={<SpeedIcon />}
              action={<SecondaryButton size="small">View Details</SecondaryButton>}
            />
          </ThemedCardGrid>
        </Box>

        <Box>
          <Typography variant="h6" gutterBottom>Stat Cards</Typography>
          <ThemedCardGrid columns={4} spacing="compact">
            <StatCard
              value="50+"
              label="Components"
              subtext="Available themed components"
              trend="up"
            />
            <StatCard
              value="12"
              label="Variants"
              subtext="Different styling options"
              trend="up"
            />
            <StatCard
              value="100%"
              label="Responsive"
              subtext="Mobile-first design"
              trend="neutral"
            />
            <StatCard
              value="A11Y"
              label="Accessible"
              subtext="WCAG 2.1 compliant"
              trend="up"
            />
          </ThemedCardGrid>
        </Box>
      </Box>

      <Divider />

      {/* Themed Section Renderer Demo */}
      <Box id="sections" sx={{ py: 6 }}>
        <Typography variant="h4" component="h2" gutterBottom align="center">
          Themed Section Renderer
        </Typography>
        <Typography variant="body1" color="text.secondary" align="center" sx={{ mb: 4, maxWidth: 600, mx: 'auto' }}>
          The section renderer creates theme-aware layouts for structured content.
        </Typography>

        <ThemedSectionRenderer section={cardsSection} />
      </Box>

      <Divider />

      {/* Theme Configuration Info */}
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="h4" component="h2" gutterBottom>
          Theme Configuration
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4, maxWidth: 800, mx: 'auto' }}>
          All themed components respect the current theme configuration. Switch between different themes 
          using the theme selector to see how components adapt their appearance, behavior, and layout.
        </Typography>

        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 4, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            <CodeIcon color="primary" sx={{ fontSize: 40 }} />
            <Typography variant="h6">Configurable</Typography>
            <Typography variant="body2" color="text.secondary">
              Every aspect can be customized through theme configuration
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            <SecurityIcon color="primary" sx={{ fontSize: 40 }} />
            <Typography variant="h6">Type Safe</Typography>
            <Typography variant="body2" color="text.secondary">
              Full TypeScript support with comprehensive type definitions
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
            <SpeedIcon color="primary" sx={{ fontSize: 40 }} />
            <Typography variant="h6">Performant</Typography>
            <Typography variant="body2" color="text.secondary">
              Optimized for performance with minimal runtime overhead
            </Typography>
          </Box>
        </Box>

        <Box sx={{ mt: 4 }}>
          <ThemedButtonGroup spacing="normal">
            <PrimaryButton href="/about">Learn More</PrimaryButton>
            <SecondaryButton href="https://github.com/open-verifiable" target="_blank">
              View Source
            </SecondaryButton>
          </ThemedButtonGroup>
        </Box>
      </Box>
    </Box>
  );
};

export default ThemedComponentsDemo;
