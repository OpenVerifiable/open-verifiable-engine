import React from 'react';
import { Box, Typography, FormControlLabel, Checkbox } from '@mui/material';

interface TrainingPreferencesProps {
  value: { aiInference: string; aiGenerativeTraining: string };
  onChange: (value: { aiInference: string; aiGenerativeTraining: string }) => void;
  disabled?: boolean;
}

export const TrainingPreferences: React.FC<TrainingPreferencesProps> = ({ 
  value, 
  onChange, 
  disabled 
}) => {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" sx={{ mb: 1 }}>
        AI Training Preferences
      </Typography>
      <FormControlLabel
        control={
          <Checkbox
            checked={value.aiInference === 'notAllowed'}
            onChange={(e) => onChange({
              ...value,
              aiInference: e.target.checked ? 'notAllowed' : 'allowed'
            })}
            disabled={disabled}
          />
        }
        label="Don't allow AI inference on this content"
      />
      <FormControlLabel
        control={
          <Checkbox
            checked={value.aiGenerativeTraining === 'notAllowed'}
            onChange={(e) => onChange({
              ...value,
              aiGenerativeTraining: e.target.checked ? 'notAllowed' : 'allowed'
            })}
            disabled={disabled}
          />
        }
        label="Don't allow AI training on this content"
      />
    </Box>
  );
};



