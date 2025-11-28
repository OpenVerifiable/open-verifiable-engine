# Content Credentials Integration

This webapp now includes comprehensive Content Credentials support using the C2PA (Coalition for Content Provenance and Authenticity) standard. Content Credentials help users verify the authenticity and provenance of digital content.

## Features

### 🔍 Automatic Detection
- Automatically detects and verifies Content Credentials attached to images
- Shows visual indicators when credentials are found
- Supports hover interactions for quick preview

### 🎨 Material-UI Integration
- Fully integrated with Material-UI design system
- Consistent theming and responsive design
- Accessible components with proper ARIA labels

### 📱 User Experience
- **Floating Action Button**: Global access to all content credentials on the page
- **Hover Overlays**: Content credential icons appear on image hover
- **Quick Preview Popovers**: Click icons for instant credential information
- **Detailed Drawers**: Full credential inspection with verification links
- **Settings Toggle**: Enable/disable content credentials globally

### 🏷️ Content Types Supported
- **AI-Generated**: Content created by AI systems
- **AI-Edited**: Content modified using AI tools  
- **Camera-Captured**: Photos taken with compatible cameras
- **Created**: General content creation actions
- **Invalid/Unavailable**: Clear status indicators for problematic credentials

## Components

### Core Components

#### `ContentCredentialsProvider`
React context provider that manages credential state across the application.

```tsx
<ContentCredentialsProvider>
  <App />
</ContentCredentialsProvider>
```

#### `ContentCredentialsViewer`
Individual image credential overlay component.

```tsx
<ContentCredentialsViewer 
  imageSrc="path/to/image.jpg"
  isParentHovered={hovered}
  alwaysVisible={false}
/>
```

#### `ImageWithCredentials`
Material-UI Box wrapper that automatically adds credential support to images.

```tsx
<ImageWithCredentials
  src="path/to/image.jpg"
  alt="Description"
  credentialId="unique-id"
  sx={{ borderRadius: 1 }}
/>
```

#### `ContentCredentialsList`
Global floating action button and drawer for managing all page credentials.

### Integration Points

#### Section Renderer
The `ShowcaseSection` component automatically includes content credentials for all images:

```tsx
// Before
<img src={item.image} alt={item.title} />

// After  
<ImageWithCredentials
  src={item.image}
  alt={item.title}
  credentialId={`cc-showcase-${index}`}
/>
```

## Usage

### Basic Image with Credentials
```tsx
import { ImageWithCredentials } from './components/ImageWithCredentials';

<ImageWithCredentials
  src="/path/to/image.jpg"
  alt="My image"
  sx={{ width: '100%', borderRadius: 2 }}
/>
```

### Custom Implementation
```tsx
import { ContentCredentialsViewerWithHover } from './components/ContentCredentialsViewer';

<ContentCredentialsViewerWithHover
  imageSrc="/path/to/image.jpg"
  imageAlt="My image"
  anchorId="my-unique-id"
>
  <CustomImageComponent src="/path/to/image.jpg" />
</ContentCredentialsViewerWithHover>
```

### Context Usage
```tsx
import { useContentCredentials } from './contexts/ContentCredentialsContext';

const MyComponent = () => {
  const { credentialsEnabled, setCredentialsEnabled } = useContentCredentials();
  
  return (
    <Switch 
      checked={credentialsEnabled}
      onChange={(e) => setCredentialsEnabled(e.target.checked)}
    />
  );
};
```

## Dependencies

- `@contentauth/react`: React hooks for C2PA integration
- `c2pa`: Core C2PA library for credential verification
- `@mui/material`: Material-UI components and theming
- `@mui/icons-material`: Material-UI icons

## Configuration

Content Credentials are enabled by default. Users can toggle them on/off using:
- The global floating action button
- The settings in the credentials drawer
- Direct context manipulation

Settings are persisted in localStorage as `credentialsEnabled`.

## Browser Support

Content Credentials work in all modern browsers that support:
- ES2020+ JavaScript features
- Web Workers (for C2PA processing)
- Local Storage (for settings persistence)

## Security & Privacy

- All credential verification happens client-side
- No user data is transmitted to external services
- Verification URLs are generated using the official C2PA verify service
- Users maintain full control over credential display

## Accessibility

- Full keyboard navigation support
- Screen reader compatible with ARIA labels
- High contrast mode support
- Respects user motion preferences
