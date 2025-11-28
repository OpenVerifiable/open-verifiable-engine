import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { Box, Typography, Paper } from '@mui/material';
import { CloudUpload } from '@mui/icons-material';

interface DropzoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
  accept?: string;
}

export const Dropzone = ({ onFileSelected, disabled, accept }: DropzoneProps) => {
  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      onFileSelected(acceptedFiles[0]);
    }
  }, [onFileSelected]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ 
    onDrop, 
    disabled,
    multiple: false,
    accept: accept ? { [accept]: [] } : undefined
  });

  return (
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
      </Box>
    </Paper>
  );
};

