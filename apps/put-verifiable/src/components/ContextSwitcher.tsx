import React from 'react';
import {
  Box,
  Typography,
  ButtonGroup,
  Button,
  Chip,
  Tooltip
} from '@mui/material';
import {
  Palette as PaletteIcon,
  Business as BusinessIcon,
  Gavel as GavelIcon,
  Person as PersonIcon
} from '@mui/icons-material';
import { UserContext } from '@open-verifiable/core';

interface ContextSwitcherProps {
  context: UserContext;
  onChange: (context: UserContext) => void;
  showExperienceLevel?: boolean;
  showUseCase?: boolean;
  compact?: boolean;
}

export const ContextSwitcher: React.FC<ContextSwitcherProps> = ({
  context,
  onChange,
  showExperienceLevel = false,
  showUseCase = false,
  compact = false
}) => {
  const getContextIcon = (role: UserContext['role']) => {
    switch (role) {
      case 'creator': return <PaletteIcon />;
      case 'institution': return <BusinessIcon />;
      case 'regulator': return <GavelIcon />;
      case 'consumer': return <PersonIcon />;
      default: return <PersonIcon />;
    }
  };

  const getContextLabel = (role: UserContext['role']) => {
    switch (role) {
      case 'creator': return 'Creator';
      case 'institution': return 'Institution';
      case 'regulator': return 'Regulator';
      case 'consumer': return 'Consumer';
      default: return 'User';
    }
  };

  const getContextDescription = (role: UserContext['role']) => {
    switch (role) {
      case 'creator': return 'Friendly interface for content creators';
      case 'institution': return 'Formal display for institutional use';
      case 'regulator': return 'Complete transparency for regulatory review';
      case 'consumer': return 'Simple view for end users';
      default: return 'Standard view';
    }
  };

  const handleRoleChange = (newRole: UserContext['role']) => {
    onChange({ ...context, role: newRole });
  };

  if (compact) {
    return (
      <ButtonGroup size="small">
        {(['creator', 'institution', 'regulator', 'consumer'] as const).map((role) => (
          <Tooltip key={role} title={getContextDescription(role)}>
            <Button
              variant={context.role === role ? 'contained' : 'outlined'}
              onClick={() => handleRoleChange(role)}
              startIcon={getContextIcon(role)}
            >
              {getContextLabel(role)}
            </Button>
          </Tooltip>
        ))}
      </ButtonGroup>
    );
  }

  return (
    <Box>
      <Typography variant="body2" gutterBottom>
        View as:
      </Typography>
      <ButtonGroup size="small">
        {(['creator', 'institution', 'regulator', 'consumer'] as const).map((role) => (
          <Tooltip key={role} title={getContextDescription(role)}>
            <Button
              variant={context.role === role ? 'contained' : 'outlined'}
              onClick={() => handleRoleChange(role)}
              startIcon={getContextIcon(role)}
            >
              {getContextLabel(role)}
            </Button>
          </Tooltip>
        ))}
      </ButtonGroup>
      
      {showExperienceLevel && (
        <Box mt={2}>
          <Typography variant="body2" gutterBottom>
            Experience Level:
          </Typography>
          <Box display="flex" gap={1}>
            {(['novice', 'intermediate', 'expert'] as const).map((level) => (
              <Chip
                key={level}
                label={level}
                size="small"
                variant={context.experience_level === level ? 'filled' : 'outlined'}
                onClick={() => onChange({ ...context, experience_level: level })}
              />
            ))}
          </Box>
        </Box>
      )}
      
      {showUseCase && (
        <Box mt={2}>
          <Typography variant="body2" gutterBottom>
            Use Case:
          </Typography>
          <Box display="flex" gap={1}>
            {(['display', 'verification', 'compliance', 'trading'] as const).map((useCase) => (
              <Chip
                key={useCase}
                label={useCase}
                size="small"
                variant={context.use_case === useCase ? 'filled' : 'outlined'}
                onClick={() => onChange({ ...context, use_case: useCase })}
              />
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default ContextSwitcher;
