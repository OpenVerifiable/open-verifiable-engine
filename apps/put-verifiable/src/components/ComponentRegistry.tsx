import React, { useEffect, useState } from 'react';
import {
  Paper,
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Chip,
  Divider,
  useTheme,
} from '@mui/material';
import { SchemaRenderer } from './SchemaRenderer';
import { StructuredContentRenderer } from './SectionRenderer';
import { 
  loadComponentRegistryTheme, 
  getComponentStyles, 
  getGlobalStyles,
  ComponentRegistryTheme 
} from '../utils/themeLoader';
import './ComponentRegistry.css';

// WebPage component interfaces
export interface WebPageComponentProps {
  schema: any;
  uiSchema?: any;
  data: any;
  contentRef?: string;
  readOnly?: boolean;
}

// Custom hook for loading component registry theme
const useComponentRegistryTheme = () => {
  const [theme, setTheme] = useState<ComponentRegistryTheme | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const loadedTheme = await loadComponentRegistryTheme();
        setTheme(loadedTheme);
      } catch (error) {
        console.warn('Failed to load component registry theme:', error);
      } finally {
        setLoading(false);
      }
    };

    loadTheme();
  }, []);

  return { theme, loading };
};

// Generic WebPage component that uses schema.org structured data
const WebPageComponent: React.FC<WebPageComponentProps> = ({
  schema,
  uiSchema,
  data,
  contentRef,
  readOnly = false,
}) => {
  const muiTheme = useTheme();
  const { theme: componentTheme } = useComponentRegistryTheme();
  
  // Get component-specific styles from theme configuration
  const styles = getComponentStyles('webPage', { ...muiTheme, componentRegistry: componentTheme });
  
  // If data follows schema.org WebPage structure, render it semantically
  if (data && typeof data === 'object' && data['@type'] === 'WebPage') {
    return (
      <Paper 
        component="article" 
        className="web-page" 
        itemScope 
        itemType="https://schema.org/WebPage"
        elevation={styles.paper?.elevation || 1}
        sx={styles.paper?.sx || { p: 3, mb: 3 }}
      >
        {data.name && (
          <Box component="header" sx={styles.header?.sx || { mb: 3 }}>
            <Typography 
              variant={styles.title?.variant || "h3"}
              component={styles.title?.component || "h1"}
              itemProp="name"
              gutterBottom
              sx={styles.title?.sx || { 
                fontWeight: 'bold',
                color: 'primary.main',
                borderBottom: 2,
                borderColor: 'primary.main',
                pb: 1
              }}
            >
              {data.name}
            </Typography>
          </Box>
        )}
        
        {data.description && (
          <meta itemProp="description" content={data.description} />
        )}
        
        {data.mainEntity && (
          <Box component="main" itemProp="mainEntity" sx={styles.mainContent?.sx || { mb: 3 }}>
            {typeof data.mainEntity === 'string' ? (
              <Box 
                dangerouslySetInnerHTML={{ __html: data.mainEntity }}
                sx={styles.mainContent?.sx || { 
                  '& p': { mb: 2 },
                  '& h1, & h2, & h3, & h4, & h5, & h6': { 
                    color: 'primary.main',
                    mb: 1,
                    mt: 2
                  }
                }}
              />
            ) : data.mainEntity.sections ? (
              <StructuredContentRenderer content={data.mainEntity} />
            ) : (
              <SchemaRenderer 
                schema={schema}
                uiSchema={uiSchema}
                data={data.mainEntity}
                readOnly={readOnly}
              />
            )}
          </Box>
        )}
        
        {data.text && (
          <Box component="section" itemProp="text" sx={styles.textSection?.sx || { mb: 3 }}>
            <Divider sx={{ mb: 2 }} />
            <Box 
              dangerouslySetInnerHTML={{ __html: data.text }}
              sx={styles.mainContent?.sx || { 
                '& p': { mb: 2 },
                '& h1, & h2, & h3, & h4, & h5, & h6': { 
                  color: 'primary.main',
                  mb: 1,
                  mt: 2
                }
              }}
            />
          </Box>
        )}
        
        {data.author && (
          <Box component="footer" sx={styles.author?.container?.sx || { mt: 3, pt: 2 }}>
            <Divider sx={{ mb: 2 }} />
            <Box 
              itemProp="author" 
              itemScope 
              itemType="https://schema.org/Person"
              sx={styles.author?.card?.sx || { 
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                p: 2,
                bgcolor: 'grey.50',
                borderRadius: 1
              }}
            >
              <Typography variant="body2" color="text.secondary">
                Author:
              </Typography>
              <Typography variant="body1" fontWeight="medium">
                {typeof data.author === 'string' ? data.author : data.author.name}
              </Typography>
            </Box>
          </Box>
        )}
      </Paper>
    );
  }
  
  // Fallback to standard schema renderer
  return (
    <SchemaRenderer 
      schema={schema}
      uiSchema={uiSchema}
      data={data}
      readOnly={readOnly}
    />
  );
};

// AboutPage component with enhanced semantic structure
const AboutPageComponent: React.FC<WebPageComponentProps> = ({
  schema,
  uiSchema,
  data,
  contentRef,
  readOnly = false,
}) => {
  const muiTheme = useTheme();
  const { theme: componentTheme } = useComponentRegistryTheme();
  
  // Get component-specific styles from theme configuration
  const styles = getComponentStyles('aboutPage', { ...muiTheme, componentRegistry: componentTheme });
  
  // If data follows schema.org AboutPage structure, render it semantically
  if (data && typeof data === 'object' && data['@type'] === 'AboutPage') {
    return (
      <Paper 
        component="article" 
        className="about-page" 
        itemScope 
        itemType="https://schema.org/AboutPage"
        elevation={styles.paper?.elevation || 2}
        sx={styles.paper?.sx || { p: 4, mb: 3 }}
      >
        {data.name && (
          <Box component="header" className="about-header" sx={styles.header?.sx || { mb: 4, textAlign: 'center' }}>
            <Typography 
              variant={styles.title?.variant || "h2"}
              component={styles.title?.component || "h1"}
              itemProp="name"
              gutterBottom
              sx={styles.title?.sx || { 
                fontWeight: 'bold',
                color: 'primary.main',
                borderBottom: 3,
                borderColor: 'primary.main',
                pb: 2,
                mb: 3
              }}
            >
              {data.name}
            </Typography>
          </Box>
        )}
        
        {data.description && (
          <meta itemProp="description" content={data.description} />
        )}
        
        {data.about && (
          <Box component="section" className="about-section" itemProp="about" sx={styles.aboutSection?.sx || { mb: 4 }}>
            <Typography 
              variant={styles.aboutTitle?.variant || "h4"}
              component={styles.aboutTitle?.component || "h2"}
              gutterBottom
              sx={styles.aboutTitle?.sx || { 
                color: 'primary.main',
                mb: 3,
                display: 'flex',
                alignItems: 'center',
                gap: 1
              }}
            >
              <Chip 
                label={styles.aboutChip?.label || "About"}
                color={styles.aboutChip?.color || "primary"}
                variant={styles.aboutChip?.variant || "outlined"}
                size={styles.aboutChip?.size || "small"}
                sx={styles.aboutChip?.sx || { mr: 1 }}
              />
              About
            </Typography>
            {typeof data.about === 'string' ? (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <Box 
                  dangerouslySetInnerHTML={{ __html: data.about }}
                  sx={styles.mainContent?.sx || { 
                    '& p': { mb: 2 },
                    '& h1, & h2, & h3, & h4, & h5, & h6': { 
                      color: 'primary.main',
                      mb: 1,
                      mt: 2
                    }
                  }}
                />
              </Card>
            ) : (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <SchemaRenderer 
                  schema={schema}
                  uiSchema={uiSchema}
                  data={data.about}
                  readOnly={readOnly}
                />
              </Card>
            )}
          </Box>
        )}
        
        {data.mainEntity && (
          <Box component="main" itemProp="mainEntity" sx={styles.mainContent?.sx || { mb: 4 }}>
            {typeof data.mainEntity === 'string' ? (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <Box 
                  dangerouslySetInnerHTML={{ __html: data.mainEntity }}
                  sx={styles.mainContent?.sx || { 
                    '& p': { mb: 2 },
                    '& h1, & h2, & h3, & h4, & h5, & h6': { 
                      color: 'primary.main',
                      mb: 1,
                      mt: 2
                    }
                  }}
                />
              </Card>
            ) : data.mainEntity.sections ? (
              <StructuredContentRenderer content={data.mainEntity} />
            ) : (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <SchemaRenderer 
                  schema={schema}
                  uiSchema={uiSchema}
                  data={data.mainEntity}
                  readOnly={readOnly}
                />
              </Card>
            )}
          </Box>
        )}
        
        {data.author && (
          <Box component="footer" sx={styles.author?.container?.sx || { mt: 4, pt: 3 }}>
            <Divider sx={{ mb: 3 }} />
            <Card 
              variant={styles.author?.card?.variant || "outlined"}
              sx={styles.author?.card?.sx || { 
                p: 2,
                bgcolor: 'grey.50',
                border: '1px solid',
                borderColor: 'primary.light'
              }}
            >
              <Box 
                itemProp="author" 
                itemScope 
                itemType="https://schema.org/Organization"
                sx={{ 
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Chip 
                  label={styles.author?.chip?.label || "Author"}
                  color={styles.author?.chip?.color || "primary"}
                  variant={styles.author?.chip?.variant || "filled"}
                  size={styles.author?.chip?.size || "small"}
                />
                <Typography variant="body1" fontWeight="medium">
                  {typeof data.author === 'string' ? data.author : data.author.name}
                </Typography>
              </Box>
            </Card>
          </Box>
        )}
      </Paper>
    );
  }
  
  // Fallback to WebPage component
  return (
    <WebPageComponent 
      schema={schema}
      uiSchema={uiSchema}
      data={data}
      contentRef={contentRef}
      readOnly={readOnly}
    />
  );
};

// CollectionPage component for listing items
const CollectionPageComponent: React.FC<WebPageComponentProps> = ({
  schema,
  uiSchema,
  data,
  contentRef,
  readOnly = false,
}) => {
  const muiTheme = useTheme();
  const { theme: componentTheme } = useComponentRegistryTheme();
  
  // Get component-specific styles from theme configuration
  const styles = getComponentStyles('collectionPage', { ...muiTheme, componentRegistry: componentTheme });
  
  // If data follows schema.org CollectionPage structure, render it semantically
  if (data && typeof data === 'object' && data['@type'] === 'CollectionPage') {
    return (
      <Paper 
        component="article" 
        className="collection-page" 
        itemScope 
        itemType="https://schema.org/CollectionPage"
        elevation={styles.paper?.elevation || 1}
        sx={styles.paper?.sx || { p: 3, mb: 3 }}
      >
        {data.name && (
          <Box component="header" className="collection-header" sx={styles.header?.sx || { mb: 4, textAlign: 'center' }}>
            <Typography 
              variant={styles.title?.variant || "h3"}
              component={styles.title?.component || "h1"}
              itemProp="name"
              gutterBottom
              sx={styles.title?.sx || { 
                fontWeight: 'bold',
                color: 'primary.main',
                borderBottom: 2,
                borderColor: 'primary.main',
                pb: 2,
                mb: 3
              }}
            >
              {data.name}
            </Typography>
          </Box>
        )}
        
        {data.description && (
          <meta itemProp="description" content={data.description} />
        )}
        
        {data.mainEntity && Array.isArray(data.mainEntity) && (
          <Box component="main" className="collection-items" sx={styles.mainContent?.sx || { mb: 4 }}>
            <Grid container spacing={styles.grid?.container?.spacing || 3}>
              {data.mainEntity.map((item: any, index: number) => (
                <Grid 
                  item 
                  xs={styles.grid?.item?.xs || 12} 
                  sm={styles.grid?.item?.sm || 6} 
                  md={styles.grid?.item?.md || 4} 
                  key={index}
                >
                  <Card 
                    className="collection-item" 
                    itemProp="mainEntity"
                    elevation={styles.itemCard?.elevation || 2}
                    sx={styles.itemCard?.sx || { 
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
                      '&:hover': {
                        transform: 'translateY(-4px)',
                        boxShadow: 4
                      }
                    }}
                  >
                    <CardContent sx={styles.itemContent?.sx || { flexGrow: 1, p: 3 }}>
                      {typeof item === 'string' ? (
                        <Box 
                          dangerouslySetInnerHTML={{ __html: item }}
                          sx={styles.mainContent?.sx || { 
                            '& p': { mb: 2 },
                            '& h1, & h2, & h3, & h4, & h5, & h6': { 
                              color: 'primary.main',
                              mb: 1,
                              mt: 2
                            }
                          }}
                        />
                      ) : (
                        <SchemaRenderer 
                          schema={schema}
                          uiSchema={uiSchema}
                          data={item}
                          readOnly={readOnly}
                        />
                      )}
                    </CardContent>
                  </Card>
                </Grid>
              ))}
            </Grid>
          </Box>
        )}
        
        {data.mainEntity && !Array.isArray(data.mainEntity) && (
          <Box component="main" itemProp="mainEntity" sx={styles.mainContent?.sx || { mb: 4 }}>
            {typeof data.mainEntity === 'string' ? (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <Box 
                  dangerouslySetInnerHTML={{ __html: data.mainEntity }}
                  sx={styles.mainContent?.sx || { 
                    '& p': { mb: 2 },
                    '& h1, & h2, & h3, & h4, & h5, & h6': { 
                      color: 'primary.main',
                      mb: 1,
                      mt: 2
                    }
                  }}
                />
              </Card>
            ) : data.mainEntity.sections ? (
              <StructuredContentRenderer content={data.mainEntity} />
            ) : (
              <Card variant={styles.contentCard?.variant || "outlined"} sx={styles.contentCard?.sx || { p: 3 }}>
                <SchemaRenderer 
                  schema={schema}
                  uiSchema={uiSchema}
                  data={data.mainEntity}
                  readOnly={readOnly}
                />
              </Card>
            )}
          </Box>
        )}
        
        {data.numberOfItems && (
          <Box component="footer" className="collection-footer" sx={styles.footer?.container?.sx || { mt: 4, pt: 3 }}>
            <Divider sx={{ mb: 3 }} />
            <Card 
              variant={styles.footer?.card?.variant || "outlined"}
              sx={styles.footer?.card?.sx || { 
                p: 2,
                bgcolor: 'grey.50',
                textAlign: 'center'
              }}
            >
              <Box 
                itemProp="numberOfItems"
                sx={{ 
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 2
                }}
              >
                <Chip 
                  label={styles.footer?.chip?.label || "Total Items"}
                  color={styles.footer?.chip?.color || "primary"}
                  variant={styles.footer?.chip?.variant || "outlined"}
                  size={styles.footer?.chip?.size || "small"}
                />
                <Typography variant="h6" fontWeight="bold" color="primary.main">
                  {data.numberOfItems}
                </Typography>
              </Box>
            </Card>
          </Box>
        )}
      </Paper>
    );
  }
  
  // Fallback to WebPage component
  return (
    <WebPageComponent 
      schema={schema}
      uiSchema={uiSchema}
      data={data}
      contentRef={contentRef}
      readOnly={readOnly}
    />
  );
};

// Component registry mapping schema.org types to React components
export const COMPONENT_REGISTRY = {
  'AboutPage': AboutPageComponent,
  'CollectionPage': CollectionPageComponent,
  'ContactPage': WebPageComponent,
  'FAQPage': WebPageComponent,
  'ItemPage': WebPageComponent,
  'ProfilePage': WebPageComponent,
  'QAPage': WebPageComponent,
  'CheckoutPage': WebPageComponent,
  'MedicalWebPage': WebPageComponent,
  'RealEstateListing': WebPageComponent,
  'SearchResultsPage': WebPageComponent,
  'WebPage': WebPageComponent,
  // Fallback for any other schema types
  'default': SchemaRenderer,
};

export interface ComponentRegistryProps {
  schemaType: string;
  schema: any;
  uiSchema?: any;
  data: any;
  contentRef?: string;
  readOnly?: boolean;
}

export const ComponentRegistryRenderer: React.FC<ComponentRegistryProps> = ({
  schemaType,
  schema,
  uiSchema,
  data,
  contentRef,
  readOnly = false,
}) => {
  // Get the component for this schema type
  const Component = COMPONENT_REGISTRY[schemaType as keyof typeof COMPONENT_REGISTRY] || COMPONENT_REGISTRY.default;

  return (
    <Component
      schema={schema}
      uiSchema={uiSchema}
      data={data}
      contentRef={contentRef}
      readOnly={readOnly}
    />
  );
};
