import React from 'react';
import { Box, Alert, FormControlLabel, Checkbox, FormControl, InputLabel, Select, MenuItem } from '@mui/material';

interface IdentityOptionsProps {
  isAuthenticated: boolean;
  includeIdentity: boolean;
  onIncludeIdentityChange: (include: boolean) => void;
  roles: string[];
  onRolesChange: (roles: string[]) => void;
}

export const IdentityOptions: React.FC<IdentityOptionsProps> = ({
  isAuthenticated,
  includeIdentity,
  onIncludeIdentityChange,
  roles,
  onRolesChange
}) => {
  if (!isAuthenticated) {
    return (
      <Alert severity="info" sx={{ mt: 2 }}>
        Sign in to include your verified identity in the C2PA manifest
      </Alert>
    );
  }

  return (
    <Box sx={{ mt: 2 }}>
      <FormControlLabel
        control={
          <Checkbox
            checked={includeIdentity}
            onChange={(e) => onIncludeIdentityChange(e.target.checked)}
          />
        }
        label="Include my verified identity (CAWG Identity Assertion)"
      />
      {includeIdentity && (
        <FormControl fullWidth sx={{ mt: 1 }}>
          <InputLabel>Your Role</InputLabel>
          <Select
            value={roles[0] || 'cawg.creator'}
            onChange={(e) => onRolesChange([e.target.value])}
            label="Your Role"
          >
            <MenuItem value="cawg.creator">Creator</MenuItem>
            <MenuItem value="cawg.contributor">Contributor</MenuItem>
            <MenuItem value="cawg.editor">Editor</MenuItem>
            <MenuItem value="cawg.publisher">Publisher</MenuItem>
          </Select>
        </FormControl>
      )}
    </Box>
  );
};



