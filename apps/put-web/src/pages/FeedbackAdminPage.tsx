import { useEffect, useState } from 'react';
import { useLogto } from '@logto/react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Container,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Refresh,
  Edit,
  Visibility,
  FilterList,
} from '@mui/icons-material';
import { listFeedback, updateFeedback, getFeedback, type Feedback, type FeedbackStatus, type FeedbackPriority } from '../api/feedback.js';
import UserMenu from '../components/UserMenu.js';

export const FeedbackAdminPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, signIn, getAccessToken } = useLogto();
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionError, setPermissionError] = useState(false);
  const [filterStatus, setFilterStatus] = useState<FeedbackStatus | ''>('');
  const [filterType, setFilterType] = useState<string>('');
  const [selectedFeedback, setSelectedFeedback] = useState<Feedback | null>(null);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editStatus, setEditStatus] = useState<FeedbackStatus>('open');
  const [editPriority, setEditPriority] = useState<FeedbackPriority>('medium');
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  useEffect(() => {
    if (isAuthenticated) {
      loadFeedback();
    }
  }, [isAuthenticated, filterStatus, filterType]);

  const loadFeedback = async () => {
    if (!isAuthenticated) return;

    setLoading(true);
    setError(null);
    setPermissionError(false);

    try {
      const token = await getAccessToken();
      const params: Record<string, string> = {};
      if (filterStatus) params.status = filterStatus;
      if (filterType) params.type = filterType;
      
      const data = await listFeedback(params, token || undefined);
      setFeedback(data.feedback);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load feedback';
      
      // Check if it's a permission error
      if (errorMessage.includes('403') || 
          errorMessage.includes('Permission denied') || 
          errorMessage.includes('INSUFFICIENT_PERMISSIONS') ||
          errorMessage.includes('Access denied')) {
        setPermissionError(true);
        setError('You do not have permission to access the feedback admin panel. Please contact your administrator to assign you the "FeedbackAdmin" role in Logto.');
      } else {
        setError(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleView = async (id: string) => {
    try {
      const token = await getAccessToken();
      const item = await getFeedback(id, token || undefined);
      setSelectedFeedback(item);
      setViewDialogOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load feedback details');
    }
  };

  const handleEdit = (item: Feedback) => {
    setSelectedFeedback(item);
    setEditStatus(item.status);
    setEditPriority(item.priority);
    setEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedFeedback) return;

    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Authentication required');
      }

      await updateFeedback(
        selectedFeedback.id,
        {
          status: editStatus !== selectedFeedback.status ? editStatus : undefined,
          priority: editPriority !== selectedFeedback.priority ? editPriority : undefined,
        },
        token
      );

      setEditDialogOpen(false);
      setSelectedFeedback(null);
      await loadFeedback();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update feedback');
    }
  };

  const getStatusColor = (status: FeedbackStatus) => {
    switch (status) {
      case 'open': return 'default';
      case 'in_progress': return 'info';
      case 'resolved': return 'success';
      case 'closed': return 'secondary';
      default: return 'default';
    }
  };

  const getPriorityColor = (priority: FeedbackPriority) => {
    switch (priority) {
      case 'low': return 'default';
      case 'medium': return 'info';
      case 'high': return 'warning';
      case 'critical': return 'error';
      default: return 'default';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'bug': return 'error';
      case 'feature': return 'info';
      case 'verification': return 'success';
      case 'general': return 'default';
      default: return 'default';
    }
  };

  if (!isAuthenticated) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Box sx={{ textAlign: 'center', py: 8 }}>
          <Typography variant="h4" gutterBottom>
            Sign in to view feedback
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            You need to be signed in to view and manage feedback.
          </Typography>
          <Button
            variant="contained"
            onClick={() => signIn(`${window.location.origin}/auth/callback`)}
            sx={{ mt: 2 }}
          >
            Sign In
          </Button>
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Typography variant="h4" component="h1">
          Feedback Management
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <UserMenu onSignIn={() => signIn(`${window.location.origin}/auth/callback`)} />
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Status</InputLabel>
            <Select
              value={filterStatus}
              label="Status"
              onChange={(e) => setFilterStatus(e.target.value as FeedbackStatus | '')}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="open">Open</MenuItem>
              <MenuItem value="in_progress">In Progress</MenuItem>
              <MenuItem value="resolved">Resolved</MenuItem>
              <MenuItem value="closed">Closed</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>Type</InputLabel>
            <Select
              value={filterType}
              label="Type"
              onChange={(e) => setFilterType(e.target.value)}
            >
              <MenuItem value="">All</MenuItem>
              <MenuItem value="bug">Bug</MenuItem>
              <MenuItem value="feature">Feature</MenuItem>
              <MenuItem value="general">General</MenuItem>
              <MenuItem value="verification">Verification</MenuItem>
            </Select>
          </FormControl>

          <Button
            variant="outlined"
            startIcon={<Refresh />}
            onClick={loadFeedback}
            disabled={loading}
          >
            Refresh
          </Button>

          <Box sx={{ flexGrow: 1 }} />
          <Typography variant="body2" color="text.secondary">
            {feedback.length} feedback item{feedback.length !== 1 ? 's' : ''}
          </Typography>
        </Box>
      </Paper>

      {/* Feedback Table */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : feedback.length === 0 ? (
        <Alert severity="info">
          No feedback found. {filterStatus || filterType ? 'Try adjusting your filters.' : ''}
        </Alert>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>ID</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Title</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Priority</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>Created</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {feedback.map((item) => (
                <TableRow key={item.id} hover>
                  <TableCell>
                    <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>
                      {item.id.substring(0, 8)}...
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={item.type}
                      size="small"
                      color={getTypeColor(item.type) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                    />
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={item.status.replace('_', ' ')}
                      size="small"
                      color={getStatusColor(item.status) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={item.priority}
                      size="small"
                      color={getPriorityColor(item.priority) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
                    />
                  </TableCell>
                  <TableCell>{item.category || '-'}</TableCell>
                  <TableCell>
                    <Typography variant="caption">
                      {new Date(item.created_at).toLocaleDateString()}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      <Tooltip title="View Details">
                        <IconButton
                          size="small"
                          onClick={() => handleView(item.id)}
                        >
                          <Visibility fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit Status">
                        <IconButton
                          size="small"
                          onClick={() => handleEdit(item)}
                        >
                          <Edit fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* View Dialog */}
      <Dialog
        open={viewDialogOpen}
        onClose={() => setViewDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Feedback Details
          {selectedFeedback && (
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <Chip
                label={selectedFeedback.type}
                size="small"
                color={getTypeColor(selectedFeedback.type) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
              />
              <Chip
                label={selectedFeedback.status.replace('_', ' ')}
                size="small"
                color={getStatusColor(selectedFeedback.status) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
              />
              <Chip
                label={selectedFeedback.priority}
                size="small"
                color={getPriorityColor(selectedFeedback.priority) as 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'}
              />
            </Box>
          )}
        </DialogTitle>
        <DialogContent>
          {selectedFeedback && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                label="Title"
                value={selectedFeedback.title}
                fullWidth
                InputProps={{ readOnly: true }}
                variant="outlined"
              />
              <TextField
                label="Description"
                value={selectedFeedback.description || ''}
                fullWidth
                multiline
                rows={4}
                InputProps={{ readOnly: true }}
                variant="outlined"
              />
              {selectedFeedback.category && (
                <TextField
                  label="Category"
                  value={selectedFeedback.category}
                  fullWidth
                  InputProps={{ readOnly: true }}
                  variant="outlined"
                />
              )}
              <TextField
                label="Created"
                value={new Date(selectedFeedback.created_at).toLocaleString()}
                fullWidth
                InputProps={{ readOnly: true }}
                variant="outlined"
              />
              <TextField
                label="Updated"
                value={new Date(selectedFeedback.updated_at).toLocaleString()}
                fullWidth
                InputProps={{ readOnly: true }}
                variant="outlined"
              />
              {Object.keys(selectedFeedback.metadata || {}).length > 0 && (
                <TextField
                  label="Metadata"
                  value={JSON.stringify(selectedFeedback.metadata, null, 2)}
                  fullWidth
                  multiline
                  rows={6}
                  InputProps={{ readOnly: true }}
                  variant="outlined"
                  sx={{ fontFamily: 'monospace', fontSize: '0.875rem' }}
                />
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setViewDialogOpen(false)}>Close</Button>
          {selectedFeedback && (
            <Button
              variant="contained"
              onClick={() => {
                setViewDialogOpen(false);
                handleEdit(selectedFeedback);
              }}
            >
              Edit
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Edit Feedback</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2 }}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                value={editStatus}
                label="Status"
                onChange={(e) => setEditStatus(e.target.value as FeedbackStatus)}
              >
                <MenuItem value="open">Open</MenuItem>
                <MenuItem value="in_progress">In Progress</MenuItem>
                <MenuItem value="resolved">Resolved</MenuItem>
                <MenuItem value="closed">Closed</MenuItem>
              </Select>
            </FormControl>

            <FormControl fullWidth>
              <InputLabel>Priority</InputLabel>
              <Select
                value={editPriority}
                label="Priority"
                onChange={(e) => setEditPriority(e.target.value as FeedbackPriority)}
              >
                <MenuItem value="low">Low</MenuItem>
                <MenuItem value="medium">Medium</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="critical">Critical</MenuItem>
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

