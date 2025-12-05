import React, { useState, useEffect } from 'react';
import {
  Box,
  IconButton,
  Menu,
  Typography,
  Avatar,
  Badge,
  Tooltip,
  MenuItem,
  ListItemIcon,
  ListItemText,
  CircularProgress,
  Button,
} from '@mui/material';
import {
  AccountCircle,
  Person,
  Email,
  VerifiedUser,
  ExpandMore,
  Logout,
} from '@mui/icons-material';
import { useLogto } from '@logto/react';

interface UserMenuProps {
  onSignIn?: () => void;
}

const UserMenu: React.FC<UserMenuProps> = ({ onSignIn }) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [userInfo, setUserInfo] = useState<any>(null);
  const [isLoadingUserInfo, setIsLoadingUserInfo] = useState(false);
  const { isAuthenticated, signOut, getIdTokenClaims, isLoading: authLoading } = useLogto();

  // Fetch user info when authenticated
  useEffect(() => {
    const fetchUserInfo = async () => {
      if (!isAuthenticated) {
        setUserInfo(null);
        return;
      }

      if (userInfo || isLoadingUserInfo) {
        return;
      }

      setIsLoadingUserInfo(true);
      try {
        const claims = await getIdTokenClaims();
        setUserInfo(claims);
      } catch (error) {
        console.error('Failed to fetch user info:', error);
      } finally {
        setIsLoadingUserInfo(false);
      }
    };

    fetchUserInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
  };

  const handleSignOut = () => {
    signOut(window.location.origin);
    handleMenuClose();
  };

  // Show sign in button if not authenticated
  if (!isAuthenticated) {
    return onSignIn ? (
      <Button onClick={onSignIn} variant="contained">
        Sign In with Logto
      </Button>
    ) : null;
  }

  // Show loading state
  if (authLoading) {
    return (
      <Button disabled>
        Loading...
      </Button>
    );
  }

  const userName = userInfo?.name || userInfo?.username || userInfo?.sub || 'User';
  const userEmail = userInfo?.email;
  const userAvatar = userInfo?.picture || userInfo?.avatar;
  const isVerified = userInfo?.email_verified || false;

  return (
    <>
      <Tooltip title="User Menu" arrow>
        <IconButton
          onClick={handleMenuOpen}
          sx={{
            color: 'inherit',
            '&:hover': {
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
            }
          }}
        >
          <Badge
            overlap="circular"
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            badgeContent={
              isVerified ? (
                <VerifiedUser 
                  sx={{ 
                    fontSize: 16, 
                    color: '#4CAF50',
                    backgroundColor: '#ffffff',
                    borderRadius: '50%',
                    padding: '2px'
                  }} 
                />
              ) : null
            }
          >
            {isLoadingUserInfo ? (
              <CircularProgress
                size={30}
                sx={{
                  color: 'inherit',
                  '& .MuiCircularProgress-circle': {
                    strokeLinecap: 'round',
                  }
                }}
              />
            ) : userAvatar ? (
              <Avatar
                src={userAvatar}
                alt={userName}
                sx={{ 
                  width: 30, 
                  height: 30,
                  border: isVerified ? '2px solid #4CAF50' : 'none'
                }}
              />
            ) : (
              <AccountCircle sx={{ fontSize: 30 }} />
            )}
          </Badge>
          <ExpandMore 
            sx={{ 
              fontSize: 16, 
              ml: 0.5,
              transition: 'transform 0.2s',
              transform: anchorEl ? 'rotate(180deg)' : 'rotate(0deg)'
            }} 
          />
        </IconButton>
      </Tooltip>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleMenuClose}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'right',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'right',
        }}
        PaperProps={{
          sx: {
            mt: 1,
            minWidth: 280,
            border: '1px solid rgba(0, 0, 0, 0.1)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
            borderRadius: 2,
            overflow: 'visible',
            '&::before': {
              content: '""',
              display: 'block',
              position: 'absolute',
              top: 0,
              right: 14,
              width: 10,
              height: 10,
              backgroundColor: '#ffffff',
              transform: 'translateY(-50%) rotate(45deg)',
              borderLeft: '1px solid rgba(0, 0, 0, 0.1)',
              borderTop: '1px solid rgba(0, 0, 0, 0.1)',
              zIndex: 0,
            }
          }
        }}
      >
        {/* User Profile Header */}
        <Box sx={{ p: 2, pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
            {isLoadingUserInfo ? (
              <Box sx={{ display: 'flex', alignItems: 'center', mr: 2 }}>
                <CircularProgress
                  size={48}
                  sx={{
                    color: 'primary.main',
                    '& .MuiCircularProgress-circle': {
                      strokeLinecap: 'round',
                    }
                  }}
                />
              </Box>
            ) : userAvatar ? (
              <Avatar
                src={userAvatar}
                alt={userName}
                sx={{ 
                  width: 48, 
                  height: 48,
                  mr: 2,
                  border: isVerified ? '2px solid #4CAF50' : 'none'
                }}
              />
            ) : (
              <Avatar sx={{ width: 48, height: 48, mr: 2 }}>
                <Person />
              </Avatar>
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {isLoadingUserInfo ? (
                <>
                  <Box
                    sx={{
                      width: '60%',
                      height: '20px',
                      backgroundColor: 'rgba(0, 0, 0, 0.1)',
                      borderRadius: '4px',
                      mb: 1,
                      animation: 'pulse 1.5s ease-in-out infinite',
                      '@keyframes pulse': {
                        '0%, 100%': { opacity: 0.6 },
                        '50%': { opacity: 1 }
                      }
                    }}
                  />
                  <Box
                    sx={{
                      width: '40%',
                      height: '16px',
                      backgroundColor: 'rgba(0, 0, 0, 0.1)',
                      borderRadius: '4px',
                      animation: 'pulse 1.5s ease-in-out infinite',
                      '@keyframes pulse': {
                        '0%, 100%': { opacity: 0.6 },
                        '50%': { opacity: 1 }
                      }
                    }}
                  />
                </>
              ) : (
                <>
                  <Typography
                    variant="subtitle1"
                    sx={{
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {userName}
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.5 }}>
                    {isVerified && (
                      <VerifiedUser 
                        sx={{ 
                          fontSize: 16, 
                          color: '#4CAF50',
                          mr: 0.5
                        }} 
                      />
                    )}
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: '0.75rem',
                        color: 'text.secondary',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {isVerified ? 'Verified User' : 'Unverified User'}
                    </Typography>
                  </Box>
                </>
              )}
            </Box>
          </Box>
          
          {isLoadingUserInfo ? (
            <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
              <Email sx={{ fontSize: 16, color: 'text.secondary', mr: 1 }} />
              <Box
                sx={{
                  width: '70%',
                  height: '14px',
                  backgroundColor: 'rgba(0, 0, 0, 0.1)',
                  borderRadius: '4px',
                  animation: 'pulse 1.5s ease-in-out infinite',
                  '@keyframes pulse': {
                    '0%, 100%': { opacity: 0.6 },
                    '50%': { opacity: 1 }
                  }
                }}
              />
            </Box>
          ) : userEmail && (
            <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
              <Email sx={{ fontSize: 16, color: 'text.secondary', mr: 1 }} />
              <Typography
                variant="body2"
                sx={{
                  fontSize: '0.75rem',
                  color: 'text.secondary',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {userEmail}
              </Typography>
            </Box>
          )}
        </Box>

        <MenuItem 
          onClick={handleSignOut}
          sx={{
            py: 1.5,
            px: 2,
            '&:hover': {
              backgroundColor: 'rgba(255, 0, 0, 0.05)',
            }
          }}
        >
          <ListItemIcon>
            <Logout sx={{ color: '#d32f2f' }} />
          </ListItemIcon>
          <ListItemText 
            primary="Sign Out"
            primaryTypographyProps={{
              sx: { color: '#d32f2f' }
            }}
          />
        </MenuItem>
      </Menu>
    </>
  );
};

export default UserMenu;

