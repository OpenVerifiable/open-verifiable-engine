import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Box, Typography, Paper, Chip } from '@mui/material';
import { CloudUpload } from '@mui/icons-material';

interface DropzoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  showFileTypeInfo?: boolean; // Whether to show file type information
}

// Supported MIME types for C2PA signing
export const SUPPORTED_SIGNING_TYPES = {
  images: ['image/jpeg', 'image/png', 'image/tiff', 'image/avif', 'image/heif', 'image/heic', 'image/webp'],
  videos: ['video/mp4', 'video/quicktime', 'video/x-msvideo'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/wave', 'audio/x-wav', 'audio/flac', 'audio/x-flac'],
  documents: ['application/pdf'],
};

export const SUPPORTED_EXTENSIONS = [
  // Images
  '.jpg', '.jpeg', '.png', '.tiff', '.tif', '.avif', '.heif', '.heic', '.webp',
  // Videos
  '.mp4', '.mov', '.avi',
  // Audio
  '.mp3', '.wav', '.flac',
  // Documents
  '.pdf',
];

export const Dropzone = ({ onFileSelected, disabled, showFileTypeInfo = true }: DropzoneProps) => {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      onFileSelected(acceptedFiles[0]);
    }
  }, [onFileSelected]);

  const { getRootProps, getInputProps, isDragActive, fileRejections } = useDropzone({ 
    onDrop, 
    disabled,
    multiple: false,
    accept: {
      // Images
      'image/jpeg': ['.jpg', '.jpeg'],
      'image/png': ['.png'],
      'image/tiff': ['.tiff', '.tif'],
      'image/avif': ['.avif'],
      'image/heif': ['.heif'],
      'image/heic': ['.heic'],
      'image/webp': ['.webp'],
      // Videos
      'video/mp4': ['.mp4'],
      'video/quicktime': ['.mov'],
      'video/x-msvideo': ['.avi'],
      // Audio
      'audio/mpeg': ['.mp3'],
      'audio/wav': ['.wav'],
      'audio/wave': ['.wav'],
      'audio/x-wav': ['.wav'],
      'audio/flac': ['.flac'],
      'audio/x-flac': ['.flac'],
      // Documents
      'application/pdf': ['.pdf'],
    }
  });

  return (
    <Box>
      <Paper
        {...getRootProps()} 
        elevation={isDragActive ? 4 : 1}
        sx={{
          border: '2px dashed',
          borderColor: isDragActive ? 'primary.main' : 'divider',
          borderRadius: 2,
          p: 4,
          textAlign: 'center',
          cursor: disabled ? 'not-allowed' : 'pointer',
          backgroundColor: isDragActive ? 'action.hover' : 'background.paper',
          color: disabled ? 'text.disabled' : 'text.primary',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            borderColor: disabled ? 'divider' : 'primary.main',
            backgroundColor: disabled ? 'background.paper' : 'action.hover',
          },
        }}
      >
        <input {...getInputProps()} />
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <CloudUpload sx={{ fontSize: 48, color: isDragActive ? 'primary.main' : 'text.secondary' }} />
          <Typography variant="body1" color={disabled ? 'text.disabled' : 'text.primary'}>
            {isDragActive ? 'Drop the asset here ...' : "Drag 'n' drop an asset here, or click to select file"}
          </Typography>
          {showFileTypeInfo && (
            <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5, justifyContent: 'center' }}>
              <Chip label="Images" size="small" variant="outlined" />
              <Chip label="Videos" size="small" variant="outlined" />
              <Chip label="Audio" size="small" variant="outlined" />
              <Chip label="PDF" size="small" variant="outlined" />
            </Box>
          )}
        </Box>
      </Paper>
      {fileRejections.length > 0 && (
        <Box sx={{ mt: 1, p: 1, bgcolor: 'error.light', borderRadius: 1 }}>
          <Typography variant="caption" color="error.dark">
            Unsupported file type. Supported formats: JPEG, PNG, TIFF, AVIF, HEIF, WebP (images); MP4, MOV, AVI (videos); MP3, WAV, FLAC (audio); PDF
          </Typography>
        </Box>
      )}
    </Box>
  );
};



