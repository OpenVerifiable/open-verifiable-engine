import React, { useState } from 'react';
import { IconButton, Tooltip, Menu, MenuItem, ListItemIcon, ListItemText, Divider } from '@mui/material';
import { 
  LightMode as LightModeIcon, 
  DarkMode as DarkModeIcon,
  Palette as PaletteIcon,
  Settings as SettingsIcon
} from '@mui/icons-material';
import { useTheme } from '../contexts/ThemeContext';
import ThemeSelector from './ThemeSelector';

export const ThemeToggle: React.FC = () => {
  const { mode, toggleTheme, currentTheme } = useTheme();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [themeSelectorOpen, setThemeSelectorOpen] = useState(false);
  const open = Boolean(anchorEl);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleThemeSelectorOpen = () => {
    setThemeSelectorOpen(true);
    handleClose();
  };

  return (
    <>
      <Tooltip title="Theme settings">
        <IconButton
          onClick={handleClick}
          color="inherit"
          size="small"
          sx={{
            color: 'text.primary',
            '&:hover': {
              backgroundColor: 'action.hover',
            },
          }}
        >
          <PaletteIcon />
        </IconButton>
      </Tooltip>

      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        PaperProps={{
          sx: { minWidth: 200 }
        }}
      >
        <MenuItem onClick={toggleTheme}>
          <ListItemIcon>
            {mode === 'light' ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}
          </ListItemIcon>
          <ListItemText 
            primary={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`}
            secondary={currentTheme?.name}
          />
        </MenuItem>
        
        <Divider />
        
        <MenuItem onClick={handleThemeSelectorOpen}>
          <ListItemIcon>
            <SettingsIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Theme Settings" />
        </MenuItem>
      </Menu>

      <ThemeSelector 
        open={themeSelectorOpen} 
        onClose={() => setThemeSelectorOpen(false)} 
      />
    </>
  );
};
