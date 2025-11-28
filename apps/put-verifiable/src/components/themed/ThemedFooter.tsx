import React from 'react';
import {
  Box,
  Typography,
  Link,
  Container,
  Grid,
  IconButton,
  TextField,
  Button,
  Divider,
  alpha,
} from '@mui/material';
import {
  GitHub as GitHubIcon,
  Twitter as TwitterIcon,
  LinkedIn as LinkedInIcon,
  Email as EmailIcon,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { useTheme as useThemeContext } from '../../contexts/ThemeContext';
import { usePageData } from '../../contexts/PageDataContext';

export const ThemedFooter: React.FC = () => {
  const theme = useTheme();
  const { currentTheme } = useThemeContext();
  const { pageData } = usePageData();

  // Get footer config from theme or use defaults
  const footerConfig = currentTheme?.footer || {
    variant: 'standard',
    columns: 3,
    showSocial: true,
    showNewsletter: false,
    style: 'elevated',
  };

  // Get footer styles based on variant and style
  const getFooterStyles = () => {
    const baseStyles = {
      mt: 'auto',
      py: 4,
      px: 2,
    };

    switch (footerConfig.style) {
      case 'gradient':
        return {
          ...baseStyles,
          background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.1)} 0%, ${alpha(theme.palette.secondary.main, 0.1)} 100%)`,
          borderTop: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
        };
      case 'flat':
        return {
          ...baseStyles,
          backgroundColor: theme.palette.background.paper,
          borderTop: `1px solid ${theme.palette.divider}`,
        };
      default: // elevated
        return {
          ...baseStyles,
          backgroundColor: theme.palette.mode === 'light'
            ? theme.palette.grey[100]
            : theme.palette.grey[900],
          boxShadow: theme.shadows[8],
        };
    }
  };

  // Extract page-specific information from VC data
  const getPageInfo = () => {
    if (!pageData?.data?.data) {
      return {
        organizationName: 'OpenVerifiable',
        description: 'Building the future of verifiable, tamper-proof digital content.',
        socialLinks: [
          { icon: <GitHubIcon />, href: 'https://github.com/open-verifiable', label: 'GitHub' },
          { icon: <TwitterIcon />, href: 'https://twitter.com/openverifiable', label: 'Twitter' },
          { icon: <LinkedInIcon />, href: 'https://linkedin.com/company/openverifiable', label: 'LinkedIn' },
          { icon: <EmailIcon />, href: 'mailto:contact@open-verifiable.org', label: 'Email' },
        ],
        copyright: '© 2024 Open Verifiable. Built with verifiable, tamper-proof technology.'
      };
    }

    const pageInfo = pageData.data.data;
    const author = pageInfo.author;
    const currentYear = new Date().getFullYear();

    // Get organization name from author or page name
    const organizationName = author?.name || pageInfo.name?.split(' - ')[0] || 'OpenVerifiable';
    
    // Get description from page data
    const description = pageInfo.description || 'Building the future of verifiable, tamper-proof digital content.';

    // Build social links from page data
    const socialLinks = [
      { icon: <GitHubIcon />, href: 'https://github.com/open-verifiable', label: 'GitHub' },
      { icon: <TwitterIcon />, href: 'https://twitter.com/openverifiable', label: 'Twitter' },
      { icon: <LinkedInIcon />, href: 'https://linkedin.com/company/openverifiable', label: 'LinkedIn' },
      { icon: <EmailIcon />, href: 'mailto:contact@open-verifiable.org', label: 'Email' },
    ];

    // Check for GitHub link in page content
    if (pageInfo.mainEntity?.content?.sections) {
      const heroSection = pageInfo.mainEntity.content.sections.find((s: any) => s.kind === 'hero');
      if (heroSection?.data?.buttons) {
        const githubButton = heroSection.data.buttons.find((b: any) => 
          b.href?.includes('github.com') || b.label?.toLowerCase().includes('github')
        );
        if (githubButton) {
          socialLinks[0] = { icon: <GitHubIcon />, href: githubButton.href, label: 'GitHub' };
        }
      }
    }

    // Build copyright text
    const copyright = author?.name 
      ? `© ${currentYear} ${author.name}. Built with verifiable, tamper-proof technology.`
      : `© ${currentYear} Open Verifiable. Built with verifiable, tamper-proof technology.`;

    return {
      organizationName,
      description,
      socialLinks,
      copyright
    };
  };

  const pageInfo = getPageInfo();

  // Footer links organized by category
  const footerLinks = {
    product: [
      { label: 'Features', href: '/features' },
      { label: 'Documentation', href: 'https://docs.open-verifiable.org' },
      { label: 'API Reference', href: '/api' },
      { label: 'Examples', href: '/examples' },
    ],
    company: [
      { label: 'About Us', href: '/about' },
      { label: 'Blog', href: '/blog' },
      { label: 'Careers', href: '/careers' },
      { label: 'Contact', href: '/contact' },
    ],
    resources: [
      { label: 'Community', href: '/community' },
      { label: 'Support', href: '/support' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
    ],
  };

  // Newsletter component
  const NewsletterSignup = () => (
    <Box sx={{ mt: 2 }}>
      <Typography variant="h6" gutterBottom>
        Stay Updated
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Get the latest updates on verifiable technology
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, flexDirection: { xs: 'column', sm: 'row' } }}>
        <TextField
          placeholder="Enter your email"
          variant="outlined"
          size="small"
          sx={{ flex: 1 }}
        />
        <Button variant="contained" size="small">
          Subscribe
        </Button>
      </Box>
    </Box>
  );

  // Render different footer variants
  const renderFooterContent = () => {
    switch (footerConfig.variant) {
      case 'minimal':
        return (
          <Container maxWidth="lg">
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {pageInfo.copyright}
              </Typography>
              
              {footerConfig.showSocial && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {pageInfo.socialLinks.slice(0, 2).map((social) => (
                    <IconButton
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="small"
                      color="inherit"
                    >
                      {social.icon}
                    </IconButton>
                  ))}
                </Box>
              )}
            </Box>
          </Container>
        );

      case 'rich':
        return (
          <Container maxWidth="lg">
            <Grid container spacing={4}>
              <Grid item xs={12} md={4}>
                <Typography variant="h6" gutterBottom>
                  {pageInfo.organizationName}
                </Typography>
                <Typography variant="body2" color="text.secondary" paragraph>
                  {pageInfo.description}
                </Typography>
                {footerConfig.showSocial && (
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    {pageInfo.socialLinks.map((social) => (
                      <IconButton
                        key={social.label}
                        href={social.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="small"
                        color="inherit"
                      >
                        {social.icon}
                      </IconButton>
                    ))}
                  </Box>
                )}
              </Grid>
              
              <Grid item xs={12} sm={4} md={2}>
                <Typography variant="h6" gutterBottom>
                  Product
                </Typography>
                {footerLinks.product.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: 'block', mb: 1, textDecoration: 'none', '&:hover': { color: 'primary.main' } }}
                  >
                    {link.label}
                  </Link>
                ))}
              </Grid>
              
              <Grid item xs={12} sm={4} md={2}>
                <Typography variant="h6" gutterBottom>
                  Company
                </Typography>
                {footerLinks.company.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: 'block', mb: 1, textDecoration: 'none', '&:hover': { color: 'primary.main' } }}
                  >
                    {link.label}
                  </Link>
                ))}
              </Grid>
              
              <Grid item xs={12} sm={4} md={2}>
                <Typography variant="h6" gutterBottom>
                  Resources
                </Typography>
                {footerLinks.resources.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: 'block', mb: 1, textDecoration: 'none', '&:hover': { color: 'primary.main' } }}
                  >
                    {link.label}
                  </Link>
                ))}
              </Grid>
              
              {footerConfig.showNewsletter && (
                <Grid item xs={12} md={2}>
                  <NewsletterSignup />
                </Grid>
              )}
            </Grid>
            
            <Divider sx={{ my: 3 }} />
            
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {pageInfo.copyright}
              </Typography>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <Link href="/privacy" variant="body2" color="text.secondary" sx={{ textDecoration: 'none' }}>
                  Privacy
                </Link>
                <Link href="/terms" variant="body2" color="text.secondary" sx={{ textDecoration: 'none' }}>
                  Terms
                </Link>
              </Box>
            </Box>
          </Container>
        );

      case 'newsletter':
        return (
          <Container maxWidth="lg">
            <Box sx={{ textAlign: 'center', mb: 4 }}>
              <Typography variant="h5" gutterBottom>
                Stay in the Loop
              </Typography>
              <Typography variant="body1" color="text.secondary" paragraph>
                Get updates on the latest verifiable technology developments
              </Typography>
              <Box sx={{ maxWidth: 400, mx: 'auto', display: 'flex', gap: 1 }}>
                <TextField
                  placeholder="Enter your email"
                  variant="outlined"
                  size="small"
                  sx={{ flex: 1 }}
                />
                <Button variant="contained">
                  Subscribe
                </Button>
              </Box>
            </Box>
            
            <Divider sx={{ mb: 3 }} />
            
            <Grid container spacing={3}>
              {Object.entries(footerLinks).map(([category, links]) => (
                <Grid item xs={12} sm={4} key={category}>
                  <Typography variant="h6" gutterBottom sx={{ textTransform: 'capitalize' }}>
                    {category}
                  </Typography>
                  {links.map((link) => (
                    <Link
                      key={link.label}
                      href={link.href}
                      variant="body2"
                      color="text.secondary"
                      sx={{ display: 'block', mb: 1, textDecoration: 'none', '&:hover': { color: 'primary.main' } }}
                    >
                      {link.label}
                    </Link>
                  ))}
                </Grid>
              ))}
            </Grid>
            
            <Divider sx={{ my: 3 }} />
            
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {pageInfo.copyright}
              </Typography>
              
              {footerConfig.showSocial && (
                <Box sx={{ display: 'flex', gap: 1 }}>
                  {pageInfo.socialLinks.map((social) => (
                    <IconButton
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="small"
                      color="inherit"
                    >
                      {social.icon}
                    </IconButton>
                  ))}
                </Box>
              )}
            </Box>
          </Container>
        );

      default: // standard
        const columns = Math.min(footerConfig.columns, 4);
        const linkCategories = Object.entries(footerLinks).slice(0, columns);
        
        return (
          <Container maxWidth="lg">
            <Grid container spacing={4}>
              <Grid item xs={12} md={6}>
                <Typography variant="h6" gutterBottom>
                  {pageInfo.organizationName}
                </Typography>
                <Typography variant="body2" color="text.secondary" paragraph>
                  {pageInfo.description}
                </Typography>
                {footerConfig.showSocial && (
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    {pageInfo.socialLinks.map((social) => (
                      <IconButton
                        key={social.label}
                        href={social.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        size="small"
                        color="inherit"
                      >
                        {social.icon}
                      </IconButton>
                    ))}
                  </Box>
                )}
                {footerConfig.showNewsletter && <NewsletterSignup />}
              </Grid>
              
              {linkCategories.map(([category, links]) => (
                <Grid item xs={6} md={6/columns} key={category}>
                  <Typography variant="h6" gutterBottom sx={{ textTransform: 'capitalize' }}>
                    {category}
                  </Typography>
                  {links.map((link) => (
                    <Link
                      key={link.label}
                      href={link.href}
                      variant="body2"
                      color="text.secondary"
                      sx={{ display: 'block', mb: 1, textDecoration: 'none', '&:hover': { color: 'primary.main' } }}
                    >
                      {link.label}
                    </Link>
                  ))}
                </Grid>
              ))}
            </Grid>
            
            <Divider sx={{ my: 3 }} />
            
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {pageInfo.copyright}
              </Typography>
              <Box sx={{ display: 'flex', gap: 2 }}>
                <Link href="/privacy" variant="body2" color="text.secondary" sx={{ textDecoration: 'none' }}>
                  Privacy
                </Link>
                <Link href="/terms" variant="body2" color="text.secondary" sx={{ textDecoration: 'none' }}>
                  Terms
                </Link>
              </Box>
            </Box>
          </Container>
        );
    }
  };

  return (
    <Box
      component="footer"
      sx={getFooterStyles()}
      data-footer-variant={footerConfig.variant}
      data-footer-style={footerConfig.style}
    >
      {renderFooterContent()}
    </Box>
  );
};
