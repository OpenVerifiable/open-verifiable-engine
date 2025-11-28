import React from 'react';
import { Box, BoxProps } from '@mui/material';
import { ContentCredentialsViewerWithHover } from './ContentCredentialsViewer';

interface ImageWithCredentialsProps extends Omit<BoxProps, 'component'> {
  src: string;
  alt?: string;
  title?: string;
  imageStyle?: React.CSSProperties;
  imageClassName?: string;
  showCredentials?: boolean;
  credentialId?: string;
}

/**
 * A Material-UI wrapper component that renders an image with optional content credentials overlay.
 * Uses Box component for consistent styling and layout.
 */
export const ImageWithCredentials: React.FC<ImageWithCredentialsProps> = ({
  src,
  alt = "Image",
  title,
  imageStyle,
  imageClassName,
  showCredentials = true,
  credentialId,
  sx,
  ...boxProps
}) => {
  const defaultImageStyle: React.CSSProperties = {
    width: '100%',
    height: 'auto',
    display: 'block',
    ...imageStyle,
  };

  if (!showCredentials) {
    return (
      <Box
        component="img"
        src={src}
        alt={alt}
        title={title}
        sx={defaultImageStyle}
        className={imageClassName}
        {...boxProps}
      />
    );
  }

  return (
    <ContentCredentialsViewerWithHover
      imageSrc={src}
      imageAlt={alt}
      imageTitle={title}
      imageStyle={defaultImageStyle}
      imageClassName={imageClassName}
      anchorId={credentialId}
      {...boxProps}
    >
      <Box
        component="img"
        src={src}
        alt={alt}
        title={title}
        sx={defaultImageStyle}
        className={imageClassName}
      />
    </ContentCredentialsViewerWithHover>
  );
};

export default ImageWithCredentials;
