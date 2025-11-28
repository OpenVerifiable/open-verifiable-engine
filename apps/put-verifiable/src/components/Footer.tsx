import React from 'react';
import { Box, Typography, Link, Container } from '@mui/material';
import { usePageData } from '../contexts/PageDataContext';

export const Footer: React.FC = () => {
  const { pageData } = usePageData();

  // Extract footer information from theme data
  const getFooterInfo = () => {
    if (!pageData?.data?.data) {
      return {
        copyright: '© 2024 Open Verifiable. Built with verifiable, tamper-proof technology.',
        tagline: 'Verifiable, tamper-proof technology',
        links: [
          { label: 'GitHub', href: 'https://github.com/open-verifiable' },
          { label: 'Documentation', href: 'https://docs.open-verifiable.org' }
        ],
        social: []
      };
    }

    const pageInfo = pageData.data.data;
    const theme = pageInfo.theme;
    const currentYear = new Date().getFullYear();

    // Use theme-specific footer content if available
    if (theme?.footer?.content) {
      const footerContent = theme.footer.content;
      return {
        copyright: footerContent.copyright || `© ${currentYear} ${pageInfo.author?.name || 'Open Verifiable'}. Built with verifiable, tamper-proof technology.`,
        tagline: footerContent.tagline || 'Built with verifiable, tamper-proof technology',
        links: footerContent.links || [
          { label: 'GitHub', href: 'https://github.com/open-verifiable' },
          { label: 'Documentation', href: 'https://docs.open-verifiable.org' }
        ],
        social: footerContent.social || []
      };
    }

    // Fallback to page data if no theme footer content
    const author = pageInfo.author;
    const copyrightText = author?.name 
      ? `© ${currentYear} ${author.name}. Built with verifiable, tamper-proof technology.`
      : `© ${currentYear} Open Verifiable. Built with verifiable, tamper-proof technology.`;

    // Extract links from page content or use defaults
    const links = [];
    
    // Add GitHub link if available in page data
    if (pageInfo.mainEntity?.content?.sections) {
      const heroSection = pageInfo.mainEntity.content.sections.find((s: any) => s.kind === 'hero');
      if (heroSection?.data?.buttons) {
        const githubButton = heroSection.data.buttons.find((b: any) => 
          b.href?.includes('github.com') || b.label?.toLowerCase().includes('github')
        );
        if (githubButton) {
          links.push({ label: 'GitHub', href: githubButton.href });
        }
      }
    }

    // Add documentation link
    links.push({ label: 'Documentation', href: 'https://docs.open-verifiable.org' });

    // Add page-specific links if available
    if (pageInfo.name && pageInfo.name !== 'OpenVerifiable - Public Trust Infrastructure') {
      links.push({ label: 'About This Page', href: '#' });
    }

    return {
      copyright: copyrightText,
      tagline: 'Built with verifiable, tamper-proof technology',
      links,
      social: []
    };
  };

  const footerInfo = getFooterInfo();

  return (
    <Box
      component="footer"
      sx={{
        py: 3,
        px: 2,
        mt: 'auto',
        backgroundColor: (theme: any) =>
          theme.palette.mode === 'light'
            ? theme.palette.grey[200]
            : theme.palette.grey[800],
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            justifyContent: 'space-between',
            alignItems: { xs: 'center', sm: 'flex-start' },
            gap: 2,
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {footerInfo.copyright}
            </Typography>
            {footerInfo.tagline && (
              <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                {footerInfo.tagline}
              </Typography>
            )}
          </Box>
          
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: { xs: 'center', sm: 'flex-end' } }}>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: { xs: 'center', sm: 'flex-end' } }}>
              {footerInfo.links.map((link: any, index: number) => (
                <Link
                  key={index}
                  href={link.href}
                  target={link.href.startsWith('http') ? '_blank' : undefined}
                  rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  variant="body2"
                  color="text.secondary"
                >
                  {link.label}
                </Link>
              ))}
            </Box>
            {footerInfo.social && footerInfo.social.length > 0 && (
              <Box sx={{ display: 'flex', gap: 1, justifyContent: { xs: 'center', sm: 'flex-end' } }}>
                {footerInfo.social.map((social: any, index: number) => (
                  <Link
                    key={index}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="body2"
                    color="text.secondary"
                    sx={{ textTransform: 'capitalize' }}
                  >
                    {social.platform}
                  </Link>
                ))}
              </Box>
            )}
          </Box>
        </Box>
      </Container>
    </Box>
  );
};
