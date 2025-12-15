import { useEffect, useState } from 'react';
import { useLogto } from '@logto/react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Paper,
  Container,
  LinearProgress,
  Alert,
  Chip,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Stack,
  CircularProgress,
  IconButton,
  TextField,
} from '@mui/material';
import UserMenu from '../components/UserMenu';
import {
  CheckCircle,
  Lock,
  Download,
  ContentCopy,
  Edit,
  Publish,
  Link as LinkIcon,
  VerifiedUser,
  Info,
  Cancel,
  Warning,
} from '@mui/icons-material';
import { Dropzone } from '../components/Dropzone.js';
import { IPTCInfo } from '../components/IPTCInfo.js';
import { IdentityCTA } from '../components/IdentityCTA.js';
import { TrainingPreferences } from '../components/TrainingPreferences.js';
import { IdentityOptions } from '../components/IdentityOptions.js';
import { useDIDComm } from '../hooks/useDIDComm.js';
import { useC2paUpload } from '../hooks/useC2paUpload.js';
import type { C2paUploadData } from '../hooks/useC2paUpload.js';
import { getFlagDefinition, localizeFlag, getFlagDisplayName } from '../lib/flag-registry.js';
import type { UploadResult, RiskFlag, FormatSupportInfo } from '@ove/schemas';
import QRCode from 'react-qr-code'; // Need to install this dependency if not present
import { hashToMnemonic } from '../lib/hash-mnemonic.js';
import { FeedbackWidget } from '../components/FeedbackWidget.js';

// Dynamic imports for specialized renderers (loaded on demand)
let reactPdfLoaded = false;
let reactPdfModule: unknown = null; // Store the module reference
let reactPlayerLoaded = false;
let reactReaderLoaded = false;
let mammothLoaded = false;
let xlsxLoaded = false;

const loadReactPdf = async () => {
  // Return cached module if already loaded
  if (reactPdfLoaded && reactPdfModule) {
    return reactPdfModule;
  }
  try {
    const reactPdf = await import('react-pdf');
    reactPdfLoaded = true;
    reactPdfModule = reactPdf; // Cache the module
    // Configure worker (only on first load)
    // Use jsdelivr CDN which has better CORS support than unpkg
    reactPdf.pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${reactPdf.pdfjs.version}/build/pdf.worker.min.mjs`;
    return reactPdf;
  } catch {
    return null;
  }
};

const loadReactPlayer = async () => {
  if (reactPlayerLoaded) return await import('react-player');
  try {
    reactPlayerLoaded = true;
    return await import('react-player');
  } catch {
    return null;
  }
};

const loadReactReader = async () => {
  if (reactReaderLoaded) return await import('react-reader');
  try {
    reactReaderLoaded = true;
    return await import('react-reader');
  } catch {
    return null;
  }
};

const loadMammoth = async () => {
  if (mammothLoaded) return await import('mammoth');
  try {
    mammothLoaded = true;
    return await import('mammoth');
  } catch {
    return null;
  }
};

const loadXlsx = async () => {
  if (xlsxLoaded) return await import('xlsx');
  try {
    xlsxLoaded = true;
    return await import('xlsx');
  } catch {
    return null;
  }
};

// Replaced local interfaces with types from @ove/schemas
// interface FormatSupportInfo ...
// interface UploadResult ...

const formatDateStringToLocal = (dateString?: string) => {
  if (!dateString) return 'Unknown date';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return 'Unknown date';

  const formatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return formatter.format(date);
};

const getDisclosureLabel = (manifest?: Record<string, unknown>): string | undefined => {
  try {
    // Handle both array and object formats for assertions
    const assertions = manifest?.assertions;
    const assertionsArray = Array.isArray(assertions) 
      ? assertions 
      : assertions?.data && Array.isArray(assertions.data)
        ? assertions.data
        : [];
    
    if (!assertionsArray.length) return undefined;

    const actionsAssertion = assertionsArray.find(
      (assertion: Record<string, unknown>) =>
        assertion?.label === 'stds.schema-org.CreativeWork' ||
        assertion?.label === 'c2pa.actions' ||
        assertion?.label === 'c2pa.actions.v2' ||
        (assertion?.data && 'actions' in assertion.data),
    );

    const firstAction = actionsAssertion?.data?.actions?.[0];
    const digitalSourceType = firstAction?.digitalSourceType || firstAction?.digital_source_type;
    const action = firstAction?.action;

    if (digitalSourceType?.includes?.('trainedAlgorithmicMedia')) return 'AI-generated';
    if (digitalSourceType?.includes?.('compositeWithTrainedAlgorithmicMedia')) return 'AI-edited';
    if (digitalSourceType?.includes?.('digitalCapture')) return 'Camera-captured';
    if (action === 'c2pa.created' && !digitalSourceType) return 'Created';
  } catch {
    // ignore parsing errors
  }
  return undefined;
};

const extractAuthors = (manifest?: Record<string, unknown>): string[] => {
  try {
    // Handle both array and object formats for assertions
    const assertions = manifest?.assertions;
    const assertionsArray = Array.isArray(assertions) 
      ? assertions 
      : assertions?.data && Array.isArray(assertions.data)
        ? assertions.data
        : [];
    
    if (!assertionsArray.length) return [];
    
    const creativeWork = assertionsArray.find((assertion: Record<string, unknown>) => 
      assertion?.label === 'stds.schema-org.CreativeWork'
    );
    const authors = creativeWork?.data?.author;
    if (!Array.isArray(authors)) return [];
    return authors.map((author: Record<string, unknown> | string) => {
      if (typeof author === 'string') return author;
      return (author as Record<string, unknown>).name as string | undefined || author as string;
    }).filter(Boolean) as string[];
  } catch {
    return [];
  }
};

type ValidationSeverity = 'success' | 'info' | 'warning' | 'error';

interface ValidationMessage {
  code: string;
  explanation?: string;
  url?: string;
  severity: ValidationSeverity;
  remediation?: string;
  flagIcon?: string;
  registryReference?: string; // DID/DLR reference to flag registry
  isExternal?: boolean; // Whether flag is from external namespace
  namespace?: string; // Namespace identifier (e.g., "ove", "custom-namespace")
  iptcUri?: string; // IPTC NewsCodes URI for digitalSourceType
}

const parseValidationMessages = (provenance?: Record<string, unknown>): ValidationMessage[] => {
  const messages: ValidationMessage[] = [];
  const seen = new Set<string>();
  const manifestStore = provenance?.manifestStore;

  if (!manifestStore) return messages;

  const pushMessage = (message: ValidationMessage) => {
    const key = `${message.severity}-${message.code}-${message.url ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    messages.push(message);
  };

  const validationStatus = manifestStore.validationStatus;
  if (Array.isArray(validationStatus)) {
    validationStatus.forEach((entry: Record<string, unknown>) => {
      if (!entry?.code) return;
      pushMessage({
        code: entry.code,
        explanation: entry.explanation,
        url: entry.url,
        severity: 'error',
      });
    });
  }

  const resultGroups = manifestStore.validationResults?.activeManifest;
  if (resultGroups) {
    const mappings: Record<string, ValidationSeverity> = {
      success: 'success',
      informational: 'info',
      failure: 'error',
    };

    Object.entries(mappings).forEach(([group, severity]) => {
      const entries = resultGroups[group];
      if (!Array.isArray(entries)) return;
      entries.forEach((entry: Record<string, unknown>) => {
        if (!entry?.code) return;
        pushMessage({
          code: entry.code,
          explanation: entry.explanation,
          url: entry.url,
          severity,
        });
      });
    });
  }

  return messages;
};

const validationSeverityStyles: Record<ValidationSeverity, { icon: string; color: string; background: string }> = {
  success: { icon: '✅', color: '#15803d', background: 'rgba(34,197,94,0.12)' },
  info: { icon: 'ℹ️', color: '#0369a1', background: 'rgba(59,130,246,0.12)' },
  warning: { icon: '⚠️', color: '#b45309', background: 'rgba(251,191,36,0.15)' },
  error: { icon: '❌', color: '#b91c1c', background: 'rgba(248,113,113,0.15)' },
};

const mapRiskFlagsToValidationMessages = (riskFlags?: RiskFlag[]): ValidationMessage[] => {
  if (!Array.isArray(riskFlags) || riskFlags.length === 0) return [];

  const severityMap: Record<string, ValidationSeverity> = {
    critical: 'error',
    high: 'error',
    medium: 'warning',
    low: 'info',
    warning: 'warning',
    info: 'info',
    pass: 'success',
  };

  // Map flags and deduplicate by normalized flagId (handles legacy mappings)
  const seenFlagIds = new Set<string>();
  const messages: ValidationMessage[] = [];

  for (const flag of riskFlags) {
    // Handle both 'code' and 'flagId' fields for backward compatibility
    const flagObj = flag as Record<string, unknown> & { code?: string; flagId?: string };
    const flagId = flagObj.code || flagObj.flagId;
    if (!flagId) continue;

    // Get flag definition (handles external flags)
    const flagDef = getFlagDefinition(flagId, {
      severity: flag.severity,
      category: flag.category,
      details: flagObj.details as string | undefined,
      registryReference: flagObj.registryReference as string | undefined
    });
    const normalizedFlagId = flagDef?.flagId || flagId;

    // Skip if we've already seen this normalized flag
    if (seenFlagIds.has(normalizedFlagId)) continue;
    seenFlagIds.add(normalizedFlagId);

    const localized = flagDef ? localizeFlag(flagDef, 'en') : null;
    const isExternal = flagDef?.namespace && flagDef.namespace !== 'ove';
    // Registry reference: prefer from flag object (for external flags), fallback to flag definition
    const registryRef = flagObj.registryReference as string | undefined || flagDef?.registryReference;
    
    // Extract IPTC URI from metadata if present
    const flagMetadata = flagObj.metadata as Record<string, unknown> | undefined;
    const iptcUri = flagMetadata?.iptcUri as string | undefined || flagMetadata?.digitalSourceType as string | undefined;
    
    messages.push({
      code: normalizedFlagId,
      explanation: localized?.description || flagObj.message as string | undefined || flagObj.details as string | undefined || getFlagDisplayName(flagId),
      severity: severityMap[flag.severity] ?? 'warning',
      remediation: localized?.remediation,
      flagIcon: flagDef?.icon,
      // Add registry reference for display
      registryReference: registryRef,
      isExternal: Boolean(isExternal),
      namespace: flagDef?.namespace || (isExternal ? 'external' : 'ove'),
      // Add IPTC URI for fetching definitions
      iptcUri: typeof iptcUri === 'string' && iptcUri.startsWith('http://cv.iptc.org/') ? iptcUri : undefined,
    });
  }

  return messages;
};

const getFileTypeCategory = (fileType?: string): 'image' | 'audio' | 'video' | 'pdf' | 'zip' | 'document' | 'unknown' => {
  if (!fileType) return 'unknown';
  if (fileType.startsWith('image/')) return 'image';
  if (fileType.startsWith('audio/')) return 'audio';
  if (fileType.startsWith('video/')) return 'video';
  if (fileType === 'application/pdf') return 'pdf';
  if (fileType === 'application/zip' || 
      fileType === 'application/epub+zip' ||
      fileType.startsWith('application/vnd.openxmlformats') ||
      fileType.startsWith('application/vnd.oasis.opendocument') ||
      fileType === 'application/oxps' ||
      fileType === 'application/vnd.ms-xpsdocument') return 'zip';
  if (fileType.startsWith('application/') || fileType.startsWith('text/')) return 'document';
  return 'unknown';
};

const getFileTypeIcon = (fileType?: string): string => {
  const category = getFileTypeCategory(fileType);
  switch (category) {
    case 'pdf':
      return '📄';
    case 'zip':
      return '📦';
    case 'document':
      return '📝';
    default:
      return '📎';
  }
};

const getFileTypeLabel = (fileType?: string): string => {
  if (!fileType) return 'File';
  const category = getFileTypeCategory(fileType);
  switch (category) {
    case 'pdf':
      return 'PDF Document';
    case 'zip':
      if (fileType === 'application/epub+zip') return 'EPUB';
      if (fileType.includes('wordprocessingml')) return 'Word Document';
      if (fileType.includes('spreadsheetml')) return 'Excel Spreadsheet';
      if (fileType.includes('presentationml')) return 'PowerPoint Presentation';
      if (fileType.includes('opendocument.text')) return 'OpenDocument Text';
      if (fileType.includes('opendocument.spreadsheet')) return 'OpenDocument Spreadsheet';
      if (fileType.includes('opendocument.presentation')) return 'OpenDocument Presentation';
      if (fileType.includes('xps')) return 'XPS Document';
      return 'ZIP Archive';
    case 'document':
      return 'Document';
    default:
      return 'File';
  }
};

// Specialized renderer components
const PDFViewer = ({ url }: { url: string }) => {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [reactPdf, setReactPdf] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReactPdf().then((pdf) => {
      if (pdf) {
        setReactPdf(pdf);
      } else {
        setError('PDF viewer not available');
      }
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <CircularProgress size={24} sx={{ mb: 1 }} />
        <Typography variant="body2">Loading PDF viewer...</Typography>
      </Box>
    );
  }

  if (error || !reactPdf) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <Typography variant="h4" sx={{ mb: 1 }}>📄</Typography>
        <Typography variant="body2">Unable to load PDF</Typography>
      </Box>
    );
  }

  const { Document, Page } = reactPdf;

  return (
    <Box sx={{ width: '100%', height: '240px', overflow: 'auto', bgcolor: 'background.paper' }}>
      <Document
        file={url}
        onLoadSuccess={({ numPages }: { numPages: number }) => setNumPages(numPages)}
        onLoadError={(err: Error) => setError(err.message)}
        loading={
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <CircularProgress size={24} sx={{ mb: 1 }} />
            <Typography variant="body2">Loading PDF...</Typography>
          </Box>
        }
      >
        <Page
          pageNumber={pageNumber}
          width={240}
          renderTextLayer={false}
          renderAnnotationLayer={false}
        />
      </Document>
      {numPages && numPages > 1 && (
        <Box sx={{ p: 1, display: 'flex', gap: 1, justifyContent: 'center', bgcolor: 'action.hover' }}>
          <Button
            onClick={() => setPageNumber(Math.max(1, pageNumber - 1))}
            disabled={pageNumber <= 1}
            size="small"
            variant="outlined"
          >
            Previous
          </Button>
          <Typography variant="body2" sx={{ px: 1, display: 'flex', alignItems: 'center' }}>
            {pageNumber} / {numPages}
          </Typography>
          <Button
            onClick={() => setPageNumber(Math.min(numPages, pageNumber + 1))}
            disabled={pageNumber >= numPages}
            size="small"
            variant="outlined"
          >
            Next
          </Button>
        </Box>
      )}
    </Box>
  );
};

const EPUBViewer = ({ url }: { url: string }) => {
  const [reactReader, setReactReader] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReactReader().then((reader) => {
      setReactReader(reader);
      setLoading(false);
    });
  }, []);

  if (loading || !reactReader) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <Typography variant="h4" sx={{ mb: 1 }}>📚</Typography>
        <Typography variant="body2">Loading EPUB viewer...</Typography>
      </Box>
    );
  }

  const { EpubViewer } = reactReader;

  return (
    <Box sx={{ width: '100%', height: '240px', overflow: 'auto', bgcolor: 'background.paper' }}>
      <EpubViewer url={url} />
    </Box>
  );
};

const WordViewer = ({ url }: { url: string }) => {
  const [html, setHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadMammoth().then((lib) => {
      if (!lib) {
        setError('Word viewer not available');
        setLoading(false);
        return;
      }
      
      fetch(url)
        .then((res) => res.arrayBuffer())
        .then((arrayBuffer) => {
          const mammoth = lib.default || lib;
          return mammoth.convertToHtml({ arrayBuffer });
        })
        .then((result: { value: string }) => {
          setHtml(result.value);
          setLoading(false);
        })
        .catch((err: Error) => {
          setError(err.message);
          setLoading(false);
        });
    });
  }, [url]);

  if (loading) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <CircularProgress size={24} sx={{ mb: 1 }} />
        <Typography variant="body2">Loading document...</Typography>
      </Box>
    );
  }

  if (error || !html) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <Typography variant="h4" sx={{ mb: 1 }}>📝</Typography>
        <Typography variant="body2">Unable to load document</Typography>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        height: '240px',
        overflow: 'auto',
        bgcolor: 'background.paper',
        p: 2,
        color: 'text.primary',
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

const ExcelViewer = ({ url }: { url: string }) => {
  const [data, setData] = useState<Array<Array<unknown>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadXlsx().then((xlsxLib) => {
      if (!xlsxLib) {
        setError('Excel viewer not available');
        setLoading(false);
        return;
      }
      
      const XLSX = xlsxLib;
      fetch(url)
        .then((res) => res.arrayBuffer())
        .then((arrayBuffer) => {
          const workbook = XLSX.read(arrayBuffer, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
          setData(jsonData as Array<Array<unknown>>);
          setLoading(false);
        })
        .catch((err: Error) => {
          setError(err.message);
          setLoading(false);
        });
    });
  }, [url]);

  if (loading) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <CircularProgress size={24} sx={{ mb: 1 }} />
        <Typography variant="body2">Loading spreadsheet...</Typography>
      </Box>
    );
  }

  if (error || !data) {
    return (
      <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
        <Typography variant="h4" sx={{ mb: 1 }}>📊</Typography>
        <Typography variant="body2">Unable to load spreadsheet</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', height: '240px', overflow: 'auto', bgcolor: 'background.paper' }}>
      <Table size="small" sx={{ fontSize: '0.8rem' }}>
        <TableBody>
          {data.slice(0, 20).map((row, i) => (
            <TableRow key={i}>
              {row.map((cell, j) => (
                <TableCell
                  key={j}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    textAlign: typeof cell === 'number' ? 'right' : 'left',
                  }}
                >
                  {cell}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
};

const PowerPointViewer = () => {
  // pptxjs requires more complex setup, showing placeholder for now
  return (
    <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
      <Typography variant="h2" sx={{ mb: 1 }}>📊</Typography>
      <Typography variant="body1" sx={{ mb: 0.5 }}>PowerPoint Preview</Typography>
      <Typography variant="caption" color="text.secondary">
        Full preview coming soon
      </Typography>
    </Box>
  );
};

// New Component: C2paSignPanel
const C2paSignPanel = ({ 
  file, 
  onSignComplete,
  uploadHash,
  isAuthenticated,
  onSignIn,
  engineName
}: { 
  file: File;
  onSignComplete: (result: Record<string, unknown>) => void;
  uploadHash?: string;
  isAuthenticated?: boolean;
  onSignIn?: () => void;
  engineName?: string;
}) => {
  const { getAccessToken } = useLogto();
  const [signing, setSigning] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [anchorInfo, setAnchorInfo] = useState<Record<string, unknown> | null>(null);
  const [customTitle, setCustomTitle] = useState<string>(file.name);
  const [trainingPreferences, setTrainingPreferences] = useState({
    aiInference: 'notAllowed' as 'notAllowed' | 'allowed',
    aiGenerativeTraining: 'notAllowed' as 'notAllowed' | 'allowed'
  });
  const [identityOptions, setIdentityOptions] = useState({
    includeIdentity: false,
    roles: ['cawg.creator'] as string[]
  });
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  // Update title when file changes
  useEffect(() => {
    setCustomTitle(file.name);
  }, [file.name]);

  // Helper function to sanitize filename from custom title
  const getDownloadFilename = (): string => {
    // Get file extension from original filename
    const extension = file.name.includes('.') 
      ? file.name.substring(file.name.lastIndexOf('.'))
      : '';
    
    // Use custom title if provided and different from filename, otherwise use original filename
    const titleToUse = (customTitle && customTitle !== file.name) 
      ? customTitle 
      : file.name.replace(/\.[^/.]+$/, ''); // Remove extension from original name
    
    // Sanitize the title: remove/replace invalid filename characters
    const sanitized = titleToUse
      .replace(/[<>:"/\\|?*]/g, '-') // Replace invalid chars with dash
      .replace(/\s+/g, '-') // Replace spaces with dash for better compatibility
      .replace(/-+/g, '-') // Replace multiple dashes with single dash
      .replace(/^-|-$/g, '') // Remove leading/trailing dashes
      .trim();
    
    // If sanitized is empty, fall back to original filename without extension
    const baseName = sanitized || file.name.replace(/\.[^/.]+$/, '');
    
    return `${baseName}${extension}`;
  };

  const handleSign = async (publish: boolean) => {
    setSigning(true);
    setError(null);
    
    try {
      if (!uploadHash) {
        throw new Error('No upload hash available. Please upload the file first.');
      }

      // Get auth token if authenticated
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true' // Allow testing through ngrok free tier
      };
      
      // Add authorization header if authenticated (for identity assertion)
      if (isAuthenticated) {
        try {
          const token = await getAccessToken();
          if (token) {
            headers['Authorization'] = `Bearer ${token}`;
          }
        } catch (err) {
          // If we can't get the token, continue without it
          // The identity assertion will be skipped if auth is missing
        }
      }

      const response = await fetch(`${baseUrl}/api/v1/c2pa/sign`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          assetHash: uploadHash,
          mimeType: file.type,
          publish: publish,
          manifest: {
            title: customTitle || file.name,
            claimGenerator: engineName ? `${engineName}/1.0` : undefined,
            creativeWork: {
              title: customTitle || file.name,
              creator: engineName ? `${engineName} User` : 'Open Verifiable User',
              contentUrl: 'https://example.com/assets/' + uploadHash, // Placeholder
            },
            trainingMining: trainingPreferences,
            identityAssertion: identityOptions.includeIdentity ? {
              includeIdentity: true,
              referencedAssertions: ['cawg.training-mining', 'c2pa.actions'],
              roles: identityOptions.roles
            } : undefined,
            originVaultProofOfUpload: {
              contentId: `urn:uuid:${uploadHash}`,
              hashPropertyId: 'sha256',
              hashValue: uploadHash,
              uploadDate: new Date().toISOString(),
              encodingFormat: file.type,
              name: customTitle || file.name,
            }
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Signing failed');
      }

      const data = await response.json();
      
      // Handle success result
      if (data.signedAssetBase64) {
        // Create object URL from base64
        const byteCharacters = atob(data.signedAssetBase64);
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
          byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray], { type: data.mimeType });
        const url = URL.createObjectURL(blob);
        setSignedUrl(url);
      }

      setAnchorInfo(data.anchor);
      onSignComplete(data);
      
    } catch (err: unknown) {
      setError(err.message);
    } finally {
      setSigning(false);
    }
  };

  return (
    <Paper
      elevation={2}
      sx={{
        mt: 4,
        p: 3,
        borderRadius: 2,
        bgcolor: 'success.light',
        border: '1px solid',
        borderColor: 'success.main',
        textAlign: 'center',
      }}
    >
      <Typography variant="h6" sx={{ mb: 2, color: 'success.dark' }}>
        🖋️ Sign & Publish to Cheqd
      </Typography>
      <Typography variant="body2" sx={{ mb: 3, maxWidth: '600px', mx: 'auto', color: 'success.dark' }}>
        Generate a C2PA manifest and sign it with OpenVerifiable credentials, embedding it into the asset.
        Optionally anchor the proof to the Cheqd testnet network.
      </Typography>
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Error: {error}
        </Alert>
      )}

      {!signedUrl && (
        <Box sx={{ mb: 3, maxWidth: '500px', mx: 'auto' }}>
          <TextField
            fullWidth
            label="Content Title"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder={file.name}
            helperText="This title will be embedded in the C2PA manifest"
            variant="outlined"
            disabled={signing}
            sx={{
              '& .MuiOutlinedInput-root': {
                bgcolor: 'background.paper',
              },
            }}
          />
          
          <TrainingPreferences
            value={trainingPreferences}
            onChange={setTrainingPreferences}
            disabled={signing}
          />
          
          <IdentityOptions
            isAuthenticated={isAuthenticated || false}
            includeIdentity={identityOptions.includeIdentity}
            onIncludeIdentityChange={(include) => 
              setIdentityOptions({ ...identityOptions, includeIdentity: include })
            }
            roles={identityOptions.roles}
            onRolesChange={(roles) => 
              setIdentityOptions({ ...identityOptions, roles })
            }
          />
        </Box>
      )}
      
      {!signedUrl ? (
        isAuthenticated ? (
          <Stack direction="row" spacing={2} justifyContent="center" flexWrap="wrap">
            <Button
              onClick={() => handleSign(false)}
              disabled={signing || !uploadHash}
              variant="contained"
              color="primary"
              startIcon={<Edit />}
            >
              {signing ? 'Signing...' : 'Sign Only'}
            </Button>
            <Button
              onClick={() => handleSign(true)}
              disabled={signing || !uploadHash}
              variant="contained"
              color="success"
              startIcon={<Publish />}
            >
              {signing ? 'Signing & Anchoring...' : 'Sign & Publish'}
            </Button>
          </Stack>
        ) : (
          <IdentityCTA
            onConnect={onSignIn || (() => {})}
            onSign={() => handleSign(false)}
            signing={signing}
            disabled={!uploadHash}
            uploadHash={uploadHash}
          />
        )
      ) : (
        <Paper
          variant="outlined"
          sx={{
            textAlign: 'left',
            bgcolor: 'background.paper',
            p: 2,
            borderColor: 'success.light',
          }}
        >
          <Typography variant="subtitle1" sx={{ color: 'success.main', fontWeight: 'bold', mb: 1 }}>
            ✅ Asset Signed{anchorInfo ? ' & Anchored' : ''}!
          </Typography>
          {anchorInfo ? (
            <Box sx={{ mb: 1 }}>
              <Typography variant="body2" sx={{ mb: 0.5 }}>
                <strong>DLR ID:</strong>{' '}
                <Chip
                  label={anchorInfo.dlrId || 'N/A'}
                  size="small"
                  sx={{ ml: 0.5, fontFamily: 'monospace' }}
                />
              </Typography>
              <Typography variant="body2" sx={{ mb: 0.5 }}>
                <strong>Tx Hash:</strong>{' '}
                <Chip
                  label={anchorInfo.txHash || 'N/A'}
                  size="small"
                  sx={{ ml: 0.5, fontFamily: 'monospace' }}
                />
              </Typography>
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Asset signed but not anchored to Cheqd.
            </Typography>
          )}
          <Box sx={{ mt: 2 }}>
            <Button
              component="a"
              href={signedUrl}
              download={getDownloadFilename()}
              variant="contained"
              color="success"
              startIcon={<Download />}
              size="small"
            >
              Download Signed Asset
            </Button>
          </Box>
        </Paper>
      )}
    </Paper>
  );
};

// New Component: ConnectWalletSection
const ConnectWalletSection = ({ uploadHash }: { uploadHash: string }) => {
  const [showConnect, setShowConnect] = useState(false);
  const [invitationUrl, setInvitationUrl] = useState<string | null>(null);
  const [invitationLoading, setInvitationLoading] = useState(false);
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  const handleConnectBifold = async () => {
    setInvitationLoading(true);
    try {
      const response = await fetch(`${baseUrl}/api/v1/connect/invitation`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true' // Allow testing through ngrok free tier
        },
        body: JSON.stringify({ uploadHash }),
      });

      if (!response.ok) {
        throw new Error('Failed to create invitation');
      }

      const data = await response.json();
      setInvitationUrl(data.invitationUrl);
      setShowConnect(true);
    } catch (error) {
      console.error('Failed to create invitation:', error);
      alert('Failed to create connection invitation. Please try again.');
    } finally {
      setInvitationLoading(false);
    }
  };

  return (
    <Paper
      elevation={2}
      sx={{
        mt: 4,
        p: 3,
        borderRadius: 2,
        bgcolor: showConnect ? 'info.light' : 'warning.light',
        border: '1px solid',
        borderColor: showConnect ? 'info.main' : 'warning.main',
        textAlign: 'center',
      }}
    >
      {!showConnect ? (
        <>
          <Typography variant="h6" sx={{ mb: 2, color: 'warning.dark' }}>
            📱 Connect Your Bifold Wallet
          </Typography>
          <Typography variant="body2" sx={{ mb: 3, maxWidth: '600px', mx: 'auto', color: 'warning.dark' }}>
            Connect your Bifold wallet to receive a privacy-preserving Proof-of-Upload AnonCreds credential directly in your wallet.
          </Typography>
          <Button
            onClick={handleConnectBifold}
            disabled={invitationLoading}
            variant="contained"
            color="success"
            startIcon={<LinkIcon />}
          >
            {invitationLoading ? 'Creating invitation...' : 'Connect Bifold Wallet'}
          </Button>
        </>
      ) : invitationUrl ? (
        <>
          <Typography variant="h6" sx={{ mb: 2, color: 'info.dark' }}>
            📱 Scan to Connect
          </Typography>
          <Typography variant="body2" sx={{ mb: 3, maxWidth: '600px', mx: 'auto', color: 'info.dark' }}>
            Scan this QR code with your Bifold wallet to establish a secure connection and receive your Proof-of-Upload credential.
          </Typography>
          <Paper
            elevation={3}
            sx={{
              bgcolor: 'background.paper',
              p: 2,
              borderRadius: 2,
              display: 'inline-block',
            }}
          >
            <QRCode 
              value={invitationUrl} 
              size={256}
              level="M"
            />
          </Paper>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" sx={{ mb: 1, color: 'info.dark' }}>
              Or copy the invitation URL:
            </Typography>
            <Paper
              variant="outlined"
              sx={{
                p: 1,
                bgcolor: 'background.paper',
                borderRadius: 1,
                wordBreak: 'break-all',
                maxWidth: '500px',
                mx: 'auto',
                mb: 1,
              }}
            >
              <Typography
                component="code"
                variant="caption"
                sx={{ fontFamily: 'monospace' }}
              >
                {invitationUrl}
              </Typography>
            </Paper>
            <Button
              onClick={() => {
                navigator.clipboard.writeText(invitationUrl);
                alert('Invitation URL copied to clipboard!');
              }}
              variant="outlined"
              color="info"
              size="small"
              startIcon={<ContentCopy />}
            >
              Copy URL
            </Button>
          </Box>
        </>
      ) : null}
    </Paper>
  );
};

// New Component: CredentialOfferSection (unused but kept for future use)
const CredentialOfferSection = ({ credentialOffer }: { credentialOffer: Record<string, unknown> }) => {
  const [offerUrl, setOfferUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(true);
  const offerJson = JSON.stringify(credentialOffer);
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

  useEffect(() => {
    const storeOffer = async () => {
      try {
        const response = await fetch(`${baseUrl}/credential-offers`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true' // Allow testing through ngrok free tier
          },
          body: JSON.stringify({ offer: credentialOffer })
        });
        
        if (response.ok) {
          const { offerUrl: url } = await response.json();
          setOfferUrl(url);
        } else {
          console.error('Failed to store offer:', await response.text());
          const base64 = btoa(unescape(encodeURIComponent(offerJson)));
          setOfferUrl(`data:application/json;base64,${base64}`);
        }
      } catch (error) {
        console.error('Error storing offer:', error);
        const base64 = btoa(unescape(encodeURIComponent(offerJson)));
        setOfferUrl(`data:application/json;base64,${base64}`);
      } finally {
        setQrLoading(false);
      }
    };
    
    storeOffer();
  }, [credentialOffer, baseUrl, offerJson]);

  const hasDigitalCredentialsAPI =
    typeof navigator !== 'undefined' &&
    'credentials' in navigator &&
    typeof navigator.credentials?.create === 'function';

  const handleDownload = () => {
    const blob = new Blob([offerJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credential-offer-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDigitalCredentialsAPI = async () => {
    if (!hasDigitalCredentialsAPI) {
      alert('Digital Credentials API is not available in this browser. Please use the QR code or download option.');
      return;
    }
    try {
      const protocol = 'openid4vci';

      if (
        (window as Window & { DigitalCredential?: { userAgentAllowsProtocol?: (protocol: string) => boolean } }).DigitalCredential?.userAgentAllowsProtocol &&
        !(window as Window & { DigitalCredential?: { userAgentAllowsProtocol?: (protocol: string) => boolean } }).DigitalCredential?.userAgentAllowsProtocol?.(protocol)
      ) {
        console.warn(`User agent does not allow protocol: ${protocol}. Attempting anyway...`);
      }

      await navigator.credentials.create({
        digital: {
          requests: [
            {
              protocol,
              data: credentialOffer,
            },
          ],
        } as { digital: { requests: Array<{ protocol: string; data: unknown }> } },
      });

      alert('Credential issuance initiated! Please check your digital wallet.');
    } catch (error) {
      console.error('Error with Digital Credentials API:', error);
      alert(
        `Error accessing Digital Credentials API: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  };

  return (
    <Paper
      elevation={2}
      sx={{
        mt: 4,
        p: 3,
        borderRadius: 2,
        bgcolor: 'info.light',
        border: '1px solid',
        borderColor: 'info.main',
        textAlign: 'center',
      }}
    >
      <Typography variant="h6" sx={{ mb: 2, color: 'info.dark' }}>
        📱 Secure your upload with AnonCreds
      </Typography>
      <Typography variant="body2" sx={{ mb: 3, maxWidth: '600px', mx: 'auto', color: 'info.dark' }}>
        Scan this QR code with a supported identity wallet (e.g. Aries/Credo compatible) to receive a 
        privacy-preserving Proof-of-Upload credential. This allows you to prove you uploaded this file 
        without revealing your full identity.
      </Typography>
      
      {qrLoading ? (
        <Paper
          elevation={1}
          sx={{
            bgcolor: 'background.paper',
            p: 4,
            borderRadius: 2,
            display: 'inline-block',
          }}
        >
          <CircularProgress size={24} sx={{ mb: 1 }} />
          <Typography variant="body2" color="info.dark">Generating QR code...</Typography>
        </Paper>
      ) : offerUrl ? (
        <Paper
          elevation={3}
          sx={{
            bgcolor: 'background.paper',
            p: 2,
            borderRadius: 2,
            display: 'inline-block',
          }}
        >
          <QRCode 
            value={offerUrl} 
            size={256}
            level="M"
          />
        </Paper>
      ) : (
        <Paper
          elevation={1}
          sx={{
            bgcolor: 'background.paper',
            p: 4,
            borderRadius: 2,
            display: 'inline-block',
          }}
        >
          <Alert severity="error">Failed to generate QR code</Alert>
        </Paper>
      )}
      
      <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" sx={{ mt: 2 }}>
        {hasDigitalCredentialsAPI && (
          <Button
            onClick={handleDigitalCredentialsAPI}
            variant="contained"
            color="success"
            startIcon={<Lock />}
          >
            Use Digital Credentials API
          </Button>
        )}
        <Button
          onClick={handleDownload}
          variant="contained"
          color="primary"
          startIcon={<Download />}
        >
          Download Offer JSON
        </Button>
        <Button
          onClick={() => {
            navigator.clipboard.writeText(offerJson);
            alert('Offer copied to clipboard!');
          }}
          variant="outlined"
          color="info"
          startIcon={<ContentCopy />}
        >
          Copy to Clipboard
        </Button>
      </Stack>
    </Paper>
  );
};

const PreviewPanel = ({
  previewUrl,
  c2paData,
  fileName,
  riskFlags,
  fileType,
  formatSupport,
  uploadHash,
}: {
  previewUrl: string;
  c2paData: C2paUploadData;
  fileName?: string;
  riskFlags?: RiskFlag[];
  fileType?: string;
  formatSupport?: FormatSupportInfo;
  uploadHash?: string;
}) => {
  const disclosureLabel = getDisclosureLabel(c2paData.manifest);
  const issuedBy = c2paData.manifest?.signatureInfo?.issuer 
    || c2paData.manifest?.signature_info?.issuer 
    || c2paData.signer 
    || 'Unknown issuer';
  const issuedOn = formatDateStringToLocal(
    c2paData.manifest?.signatureInfo?.time || c2paData.manifest?.signature_info?.time
  );
  // Extract app/device name from manifest - check all possible locations
  const getAppOrDevice = (manifest?: Record<string, unknown>): string => {
    if (!manifest) return 'Unknown tool';
    
    // Check claim_generator_info array (most common in newer manifests)
    const claimGeneratorInfo = manifest.claim_generator_info || manifest.claimGeneratorInfo;
    if (Array.isArray(claimGeneratorInfo) && claimGeneratorInfo.length > 0) {
      const name = claimGeneratorInfo[0]?.name;
      if (name && typeof name === 'string') {
        return name.replace(/[_/]/g, ' ');
      }
    }
    
    // Check direct claim_generator field (legacy format)
    const claimGenerator = manifest.claim_generator || manifest.claimGenerator;
    if (claimGenerator && typeof claimGenerator === 'string') {
      // Extract first part before space/slash
      const firstPart = claimGenerator.split(/[\s/]/)[0];
      return firstPart.replace(/[_/]/g, ' ');
    }
    
    return 'Unknown tool';
  };
  
  const appUsed = getAppOrDevice(c2paData.manifest);
  const authors = extractAuthors(c2paData.manifest);
  const primaryAuthor = authors[0];
  const ingredients = Array.isArray(c2paData.manifest?.ingredients)
    ? c2paData.manifest?.ingredients
    : [];
  
  // Extract actions from manifest
  const extractActions = (manifest?: Record<string, unknown>): Array<Record<string, unknown>> => {
    if (!manifest) return [];
    const assertions = manifest.assertions || [];
    const actionsAssertion = assertions.find((a: Record<string, unknown>) => 
      a.label === 'c2pa.actions' || a.label === 'c2pa.actions.v2'
    );
    if (actionsAssertion?.data?.actions && Array.isArray(actionsAssertion.data.actions)) {
      return actionsAssertion.data.actions;
    }
    return [];
  };
  
  const formatActionName = (action: string): string => {
    const name = action.replace(/^c2pa\./, '');
    return name
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, str => str.toUpperCase())
      .trim();
  };
  
  const actions = extractActions(c2paData.manifest);

  // Interface for a manifest in the chain
  interface ManifestChainItem {
    label: string;
    title: string;
    format?: string;
    thumbnail?: string;
    validationStatus?: string;
    actions: Array<Record<string, unknown>>;
    ingredients: Array<Record<string, unknown>>;
    isActive: boolean;
    signatureInfo?: Record<string, unknown>;
  }

  // Helper function to extract full manifest chain recursively
  const extractManifestChain = (provenance?: Record<string, unknown>): ManifestChainItem[] => {
    if (!provenance) return [];

    const manifestStore = provenance.manifestStore || provenance;
    const chain: ManifestChainItem[] = [];
    const visited = new Set<string>();

    // Get manifest store structure
    if (!manifestStore?.manifests || typeof manifestStore.manifests !== 'object') {
      return [];
    }

    const manifests = manifestStore.manifests;
    const activeManifestLabel = manifestStore.active_manifest || manifestStore.activeManifest;

    // Recursive function to process a manifest and its ingredients
    const processManifest = (manifestLabel: string, isActive: boolean = false): void => {
      if (visited.has(manifestLabel)) return; // Avoid cycles
      visited.add(manifestLabel);

      const manifest = manifests[manifestLabel];
      if (!manifest) return;

      // Extract actions from this manifest
      const assertions = manifest.assertions || [];
      const actionsAssertion = assertions.find((a: Record<string, unknown>) => 
        a.label === 'c2pa.actions' || a.label === 'c2pa.actions.v2'
      );
      const manifestActions = actionsAssertion?.data?.actions || [];

      // Extract ingredients
      const manifestIngredients = Array.isArray(manifest.ingredients) ? manifest.ingredients : [];

      // Extract validation status
      let validationStatus: string | undefined;
      if (manifestStore.validation_results || manifestStore.validationResults) {
        const validationResults = manifestStore.validation_results || manifestStore.validationResults;
        const validation = validationResults[manifestLabel] || 
                          validationResults.activeManifest;
        if (validation) {
          validationStatus = validation.status || validation.code || 'unknown';
        }
      }

      // Extract thumbnail - check for thumbnail in resources or ingredient thumbnail
      let thumbnail: string | undefined;
      
      // First, check if this manifest has a thumbnail in its resources
      if (manifest.resources) {
        const resources = manifest.resources.resources || manifest.resources;
        if (typeof resources === 'object') {
          for (const [uri, resource] of Object.entries(resources)) {
            if (uri.includes('thumbnail') || uri.includes('thumb')) {
              // If it's a data URI or blob URL, use it directly
              if (typeof resource === 'string' && (resource.startsWith('data:') || resource.startsWith('blob:'))) {
                thumbnail = resource;
                break;
              }
            }
          }
        }
      }
      
      // If no thumbnail found, check if any ingredient has a thumbnail we can use
      if (!thumbnail && manifestIngredients.length > 0) {
        for (const ingredient of manifestIngredients) {
          if (ingredient.thumbnail) {
            // Check if thumbnail is a resource reference or direct data
            const thumb = ingredient.thumbnail;
            if (typeof thumb === 'string' && (thumb.startsWith('data:') || thumb.startsWith('blob:'))) {
              thumbnail = thumb;
              break;
            }
            // If thumbnail has an identifier, we might be able to resolve it from resources
            if (thumb?.identifier && manifest.resources) {
              const resources = manifest.resources.resources || manifest.resources;
              if (typeof resources === 'object' && resources[thumb.identifier]) {
                const thumbResource = resources[thumb.identifier];
                if (typeof thumbResource === 'string' && (thumbResource.startsWith('data:') || thumbResource.startsWith('blob:'))) {
                  thumbnail = thumbResource;
                  break;
                }
              }
            }
          }
        }
      }

      // Add this manifest to the chain
      chain.push({
        label: manifestLabel,
        title: manifest.title || manifestLabel,
        format: manifest.format,
        thumbnail,
        validationStatus,
        actions: manifestActions,
        ingredients: manifestIngredients,
        isActive,
        signatureInfo: manifest.signature_info || manifest.signatureInfo,
      });

      // Process ingredient manifests recursively
      for (const ingredient of manifestIngredients) {
        const ingredientManifestLabel = ingredient.active_manifest || ingredient.activeManifest;
        if (ingredientManifestLabel && manifests[ingredientManifestLabel]) {
          processManifest(ingredientManifestLabel, false);
        }
      }
    };

    // Start with the active manifest
    if (activeManifestLabel) {
      processManifest(activeManifestLabel, true);
    }

    return chain;
  };

  const manifestChain = extractManifestChain(c2paData.provenance);
  const validationMessages = parseValidationMessages(c2paData.provenance);
  const riskMessages = mapRiskFlagsToValidationMessages(riskFlags);
  const combinedMessages = [...validationMessages, ...riskMessages];
  // Determine manifest status: if provenance exists, reading is complete
  // If provenance is undefined, we're still loading
  const manifestStatus = c2paData.provenance === undefined && c2paData.isLoading
    ? { text: 'Reading Content Credentials…', color: '#a855f7' }
    : c2paData.hasManifest
      ? { text: 'Content Credentials detected', color: '#16a34a' }
      : { text: 'No Content Credentials attached', color: '#f97316' };
  
  // Log manifest status determination
  console.log(`📋 [UploadPage] Manifest status:`, {
    status: manifestStatus.text,
    hasProvenance: c2paData.provenance !== undefined,
    isLoading: c2paData.isLoading,
    hasManifest: c2paData.hasManifest,
    provenanceType: c2paData.provenance ? (c2paData.provenance.error ? 'error' : 'success') : 'undefined'
  });
  
  const fileCategory = getFileTypeCategory(fileType);

  // Format support warning
  const showFormatWarning = formatSupport && formatSupport.status === 'spec_only';
  
  return (
    <Paper
      elevation={3}
      sx={{
        mt: 4,
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'divider',
        p: 3,
        bgcolor: 'background.paper',
      }}
    >
      {showFormatWarning && (
        <Alert
          severity="warning"
          icon={<Typography variant="h6">⚠️</Typography>}
          sx={{ mb: 3 }}
        >
          <Typography variant="subtitle2" fontWeight={600} gutterBottom>
            Format Support Notice
          </Typography>
          <Typography variant="body2">
            {formatSupport.message || 
              `This file format is defined in the C2PA specification but is not yet supported by the C2PA library. The file has been uploaded and stored, but C2PA manifest validation cannot be performed until library support is added.`}
          </Typography>
          {(formatSupport as Record<string, unknown> & { specSection?: string }).specSection && (
            <Typography variant="caption" sx={{ mt: 0.5, display: 'block', fontStyle: 'italic' }}>
              C2PA Specification: Section {(formatSupport as Record<string, unknown> & { specSection?: string }).specSection}
            </Typography>
          )}
        </Alert>
      )}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        <Box sx={{ flex: '0 0 240px', maxWidth: '100%', minWidth: { xs: '100%', sm: '240px' } }}>
          <Box
            sx={{
              position: 'relative',
              borderRadius: 2,
              overflow: 'hidden',
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'grey.900',
              minHeight: '220px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {fileCategory === 'audio' ? (
              <audio
                src={previewUrl}
                controls
                style={{ maxWidth: '100%', maxHeight: '240px' }}
              >
                Your browser does not support the audio element.
              </audio>
            ) : fileCategory === 'video' ? (
              // Use native <video> for common formats, react-player for uncommon ones
              (() => {
                const VideoPlayer = () => {
                  const [usePlayer, setUsePlayer] = useState(false);
                  const [reactPlayer, setReactPlayer] = useState<unknown>(null);

                  useEffect(() => {
                    const commonFormats = ['video/mp4', 'video/webm', 'video/quicktime'];
                    if (!commonFormats.includes(fileType || '')) {
                      loadReactPlayer().then((player) => {
                        if (player) {
                          setReactPlayer(player.default || player);
                          setUsePlayer(true);
                        }
                      });
                    }
                  }, [fileType]);

                  if (usePlayer && reactPlayer) {
                    const ReactPlayer = reactPlayer;
                    return (
                      <ReactPlayer
                        url={previewUrl}
                        controls
                        width="100%"
                        height="240px"
                      />
                    );
                  }

                  return (
                    <video
                      src={previewUrl}
                      controls
                      style={{ maxWidth: '100%', maxHeight: '240px', objectFit: 'contain' }}
                    >
                      Your browser does not support the video element.
                    </video>
                  );
                };
                return <VideoPlayer />;
              })()
            ) : fileCategory === 'pdf' ? (
              <PDFViewer url={previewUrl} />
            ) : fileCategory === 'image' ? (
              <img
                src={previewUrl}
                alt={fileName ? `Preview of ${fileName}` : 'Uploaded preview'}
                style={{ maxWidth: '100%', maxHeight: '240px', objectFit: 'contain' }}
                onError={(e) => {
                  // Fallback to file icon if image fails to load
                  const target = e.target as HTMLImageElement;
                  target.style.display = 'none';
                  const parent = target.parentElement;
                  if (parent) {
                    parent.innerHTML = `
                      <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; color: #add4ef; gap: 1rem;">
                        <span style="font-size: 4rem;">${getFileTypeIcon(fileType)}</span>
                        <span style="font-size: 0.9rem; text-align: center;">${getFileTypeLabel(fileType)}</span>
                      </div>
                    `;
                  }
                }}
              />
            ) : fileType === 'application/epub+zip' ? (
              <EPUBViewer url={previewUrl} />
            ) : fileType?.includes('wordprocessingml') || fileType === 'application/msword' ? (
              <WordViewer url={previewUrl} />
            ) : fileType?.includes('spreadsheetml') || fileType === 'application/vnd.ms-excel' ? (
              <ExcelViewer url={previewUrl} />
            ) : fileType?.includes('presentationml') || fileType === 'application/vnd.ms-powerpoint' ? (
              <PowerPointViewer />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#add4ef', gap: '1rem', padding: '2rem' }}>
                <span style={{ fontSize: '4rem' }}>{getFileTypeIcon(fileType)}</span>
                <span style={{ fontSize: '0.9rem', textAlign: 'center' }}>{getFileTypeLabel(fileType)}</span>
                {fileName && (
                  <span style={{ fontSize: '0.75rem', color: '#6b7280', wordBreak: 'break-word', maxWidth: '200px' }}>
                    {fileName}
                  </span>
                )}
              </div>
            )}
            {disclosureLabel && (
              <Chip
                label={disclosureLabel}
                size="small"
                sx={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  bgcolor: 'warning.light',
                  color: 'warning.dark',
                  fontWeight: 600,
                  border: '1px solid',
                  borderColor: 'warning.main',
                }}
              />
            )}
          </Box>
          <Typography variant="body2" sx={{ mt: 1, color: manifestStatus.color, fontWeight: 600 }}>
            {manifestStatus.text}
          </Typography>
          {fileName && (
            <Typography variant="caption" sx={{ mt: 0.5, display: 'block', color: 'text.secondary', wordBreak: 'break-word' }}>
              {fileName}
            </Typography>
          )}
        </Box>

        <Box sx={{ flex: 1, minWidth: { xs: '100%', sm: '240px' } }}>
          {c2paData.hasManifest ? (
            <>
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                  Issued by
                </Typography>
                <Typography variant="body1" fontWeight={600}>
                  {issuedBy}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {issuedOn}
                </Typography>
              </Box>

              {primaryAuthor && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                    Producer
                  </Typography>
                  <Typography variant="body1">{primaryAuthor}</Typography>
                </Box>
              )}

              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                  App or device
                </Typography>
                <Typography variant="body1">{appUsed}</Typography>
              </Box>

              {actions.length > 0 && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                    Actions
                  </Typography>
                  <Stack spacing={0.5}>
                    {actions.map((action: Record<string, unknown>, index: number) => (
                      <Box key={`action-${index}`} sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Chip 
                          label={formatActionName(action.action || 'unknown')} 
                          size="small" 
                          color="primary"
                          sx={{ fontWeight: 600 }}
                        />
                        {action.softwareAgent?.name && (
                          <Typography variant="caption" color="text.secondary">
                            via {action.softwareAgent.name}
                          </Typography>
                        )}
                        {action.digitalSourceType && (
                          <Typography variant="caption" color="text.secondary">
                            • {action.digitalSourceType.includes('trainedAlgorithmicMedia') 
                              ? 'AI Generated' 
                              : action.digitalSourceType.includes('composite') 
                              ? 'Composite'
                              : 'Other'}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Stack>
                </Box>
              )}

              {/* Manifest Chain - Similar to Adobe's verify tool */}
              {manifestChain.length > 0 && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                    Manifest Chain
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Complete chain of manifests showing the provenance history:
                  </Typography>
                  <Stack spacing={2}>
                    {manifestChain.map((manifestItem, index) => (
                      <Card
                        key={`manifest-${manifestItem.label}-${index}`}
                        variant="outlined"
                        sx={{
                          border: manifestItem.isActive ? '2px solid' : '1px solid',
                          borderColor: manifestItem.isActive ? 'primary.main' : 'divider',
                          bgcolor: manifestItem.isActive ? 'action.hover' : 'background.paper',
                        }}
                      >
                        <CardContent sx={{ p: 2 }}>
                          <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                            {/* Thumbnail/Preview */}
                            <Box
                              sx={{
                                width: 120,
                                height: 120,
                                flexShrink: 0,
                                borderRadius: 1,
                                overflow: 'hidden',
                                bgcolor: 'action.hover',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: '1px solid',
                                borderColor: 'divider',
                              }}
                            >
                              {manifestItem.thumbnail ? (
                                <Box
                                  component="img"
                                  src={manifestItem.thumbnail}
                                  alt={manifestItem.title}
                                  sx={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                  }}
                                />
                              ) : previewUrl && index === 0 ? (
                                <Box
                                  component="img"
                                  src={previewUrl}
                                  alt={manifestItem.title}
                                  sx={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                  }}
                                />
                              ) : (
                                <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', p: 1 }}>
                                  No preview
                                </Typography>
                              )}
                            </Box>

                            {/* Manifest Details */}
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                <Typography variant="subtitle1" fontWeight={600} noWrap>
                                  {manifestItem.title}
                                </Typography>
                                {manifestItem.isActive && (
                                  <Chip
                                    label="Active"
                                    size="small"
                                    color="primary"
                                    sx={{ height: 20, fontSize: '0.7rem' }}
                                  />
                                )}
                                {manifestItem.validationStatus && (
                                  <Chip
                                    icon={
                                      manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid' ? (
                                        <CheckCircle />
                                      ) : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized' ? (
                                        <Warning />
                                      ) : (
                                        <Cancel />
                                      )
                                    }
                                    label={
                                      manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid'
                                        ? 'Valid'
                                        : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized'
                                        ? 'Unrecognized'
                                        : manifestItem.validationStatus
                                    }
                                    size="small"
                                    color={
                                      manifestItem.validationStatus === 'valid' || manifestItem.validationStatus === 'Valid'
                                        ? 'success'
                                        : manifestItem.validationStatus === 'unrecognized' || manifestItem.validationStatus === 'Unrecognized'
                                        ? 'warning'
                                        : 'error'
                                    }
                                    sx={{ height: 20, fontSize: '0.7rem' }}
                                  />
                                )}
                              </Box>

                              {manifestItem.format && (
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                                  Format: {manifestItem.format}
                                </Typography>
                              )}

                              {/* Actions */}
                              {manifestItem.actions.length > 0 && (
                                <Box sx={{ mb: 1 }}>
                                  <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.5 }}>
                                    Actions:
                                  </Typography>
                                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {manifestItem.actions.map((action: Record<string, unknown>, actionIndex: number) => (
                                      <Chip
                                        key={`action-${index}-${actionIndex}`}
                                        label={formatActionName(action.action || 'unknown')}
                                        size="small"
                                        variant="outlined"
                                        sx={{ height: 20, fontSize: '0.65rem' }}
                                      />
                                    ))}
                                  </Box>
                                </Box>
                              )}

                              {/* Signature Info */}
                              {manifestItem.signatureInfo && (
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                                  Signed: {manifestItem.signatureInfo.time 
                                    ? new Date(manifestItem.signatureInfo.time).toLocaleString()
                                    : 'Unknown date'}
                                </Typography>
                              )}

                              {/* Ingredient count */}
                              {manifestItem.ingredients.length > 0 && (
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                                  Uses {manifestItem.ingredients.length} ingredient{manifestItem.ingredients.length > 1 ? 's' : ''}
                                </Typography>
                              )}
                            </Box>
                          </Box>
                        </CardContent>
                      </Card>
                    ))}
                  </Stack>
                </Box>
              )}

              {ingredients.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                    Ingredients
                  </Typography>
                  <Stack direction="row" spacing={1} flexWrap="wrap">
                    {ingredients.slice(0, 4).map((ingredient: Record<string, unknown>, index: number) => (
                      <Card
                        key={`${ingredient?.title ?? ingredient?.manifest?.title ?? 'ingredient'}-${index}`}
                        variant="outlined"
                        sx={{ minWidth: '120px', p: 1 }}
                      >
                        <CardContent sx={{ p: '8px !important' }}>
                          <Typography variant="caption" fontWeight={600} noWrap>
                            {ingredient?.title || ingredient?.manifest?.title || 'Unknown file'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {ingredient?.format || ingredient?.manifest?.format || 'Unknown format'}
                          </Typography>
                          {ingredient?.manifest && (
                            <Chip label="Has credentials" size="small" color="success" sx={{ mt: 0.5, height: 16, fontSize: '0.65rem' }} />
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </Stack>
                </Box>
              )}
            </>
          ) : (
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2" color="text.secondary">
                No content credentials found in this file.
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
      
      {/* Trust Flags Summary */}
      {riskFlags && riskFlags.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Trust Flags
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            {riskFlags.map((flag, index) => {
              // Handle both 'code' and 'flagId' fields for backward compatibility
              const flagObj = flag as Record<string, unknown> & { code?: string; flagId?: string; message?: string; details?: string };
              const flagId = flagObj.code || flagObj.flagId;
              const flagDef = flagId ? getFlagDefinition(flagId) : null;
              return (
                <Chip
                  key={`flag-${flagId || index}-${index}`}
                  icon={<Box component="span">{flagDef?.icon || '⚠️'}</Box>}
                  label={flagDef ? localizeFlag(flagDef, 'en').name : getFlagDisplayName(flagId) || flagObj.message || flagObj.details || 'Unknown Flag'}
                  variant="outlined"
                  size="small"
                />
              );
            })}
          </Stack>
        </Box>
      )}
      
      {/* Connect Bifold Wallet Section */}
      {uploadHash && (
        <ConnectWalletSection uploadHash={uploadHash} />
      )}

      
      
      {combinedMessages.length > 0 && (
        <Box sx={{ mt: 3 }}>
          <Typography variant="subtitle1" fontWeight={600} gutterBottom>
            Trust Flags & Validation
          </Typography>
          <Stack spacing={1}>
            {combinedMessages.map((message, index) => {
              const { icon } = validationSeverityStyles[message.severity];
              const displayIcon = message.flagIcon || icon;
              // Use flag definition if available, but prefer message data for registry reference
              const flagDef = message.code ? getFlagDefinition(message.code, {
                severity: message.severity === 'error' ? 'critical' : message.severity === 'warning' ? 'warning' : 'info',
                details: message.explanation,
                registryReference: message.registryReference
              }) : null;
              const localized = flagDef ? localizeFlag(flagDef, 'en') : null;
              
              const severityMap: Record<ValidationSeverity, 'error' | 'warning' | 'info' | 'success'> = {
                error: 'error',
                warning: 'warning',
                info: 'info',
                success: 'success',
              };
              
              return (
                <Alert
                  key={`${message.code}-${index}`}
                  severity={severityMap[message.severity]}
                  icon={<Typography>{displayIcon}</Typography>}
                  sx={{
                    alignItems: 'flex-start',
                    '& .MuiAlert-message': { width: '100%' },
                  }}
                >
                  <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                    {localized?.name || message.explanation || message.code}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {message.explanation || localized?.description || message.code}
                  </Typography>
                  {message.iptcUri && (
                    <IPTCInfo iptcUri={message.iptcUri} />
                  )}
                  {message.remediation && (
                    <Typography variant="caption" sx={{ mt: 1, display: 'block', fontStyle: 'italic' }}>
                      💡 {message.remediation}
                    </Typography>
                  )}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                    <Chip label={message.code} size="small" sx={{ fontFamily: 'monospace', height: 20 }} />
                    {message.isExternal && message.namespace && (
                      <Chip
                        icon={<LinkIcon />}
                        label={message.namespace}
                        size="small"
                        color="primary"
                        variant="outlined"
                        sx={{ height: 20 }}
                      />
                    )}
                    {(message.registryReference || flagDef?.registryReference) && (() => {
                      const registryRef = message.registryReference || flagDef?.registryReference;
                      const flagId = message.code || '';
                      const isLocalDev = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
                      const registryUrl = isLocalDev 
                        ? `/mock-registry/flags/${flagId}.json`
                        : `https://resolver.cheqd.net/${registryRef}`;
                      
                      return (
                        <IconButton
                          component="a"
                          href={registryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          size="small"
                          color="success"
                          title={isLocalDev ? "Flag is verifiable - View definition in local mock registry" : "Flag is verifiable - View definition in cheqd registry"}
                        >
                          <CheckCircle fontSize="small" />
                        </IconButton>
                      );
                    })()}
                  </Box>
                </Alert>
              );
            })}
          </Stack>
        </Box>
      )}
    </Paper>
  );
};

export const UploadPage = () => {
  const navigate = useNavigate();
  const [result, setResult] = useState<UploadResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [engineName, setEngineName] = useState<string>('Open Verifiable Engine');
  const { isAuthenticated, signIn, signOut, isLoading: authLoading, getAccessToken, getIdTokenClaims } = useLogto();
  
  // Always use DIDComm - no HTTP fallback
  const { client: didcommClient, isReady: didcommReady, error: didcommError } = useDIDComm(true);
  // Read C2PA manifest client-side
  const c2paData = useC2paUpload(selectedFile);
  
  // Fetch engine name from API
  useEffect(() => {
    const fetchEngineName = async () => {
      try {
        const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
        const response = await fetch(`${baseUrl}/api/config/engine`, {
          headers: { 'ngrok-skip-browser-warning': 'true' }
        });
        if (response.ok) {
          const data = await response.json();
          if (data.engineName) {
            setEngineName(data.engineName);
            // Update document title
            document.title = data.engineName;
          }
        }
      } catch (error) {
        console.warn('Failed to fetch engine name, using default:', error);
      }
    };
    fetchEngineName();
  }, []);
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileSelected = async (file: File) => {
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setSelectedFile(file);
    setResult(null);
    setLoading(true);
    setProgress(0);

    // Wait a moment for C2PA to be read client-side
    await new Promise(resolve => setTimeout(resolve, 500));

    console.log('📤 Client C2PA:', c2paData.hasManifest ? `Hash: ${c2paData.c2paHash}` : 'No manifest');

    try {
      let response: UploadResult;

      // Always use DIDComm
      if (didcommReady && didcommClient) {
        console.log('Using DIDComm secure messaging');
        setProgress(50); // Simulate progress for DIDComm
        
        // Use client DID from SDK for authenticated users, or generate ephemeral did:key for anonymous
        // In production, authenticated users should use their actual DID from identity system
        const entityId = isAuthenticated && didcommClient.getClientDid() 
          ? didcommClient.getClientDid()!
          : 'did:key:z6Mkanonymous'; // Ephemeral did:key for anonymous users

        // Get user ID from ID token claims to send to backend
        // Backend will use this to fetch customer ID from Logto Management API
        let userId: string | null = null;
        if (isAuthenticated) {
          try {
            const claims = await getIdTokenClaims();
            userId = claims?.sub || null;
            if (userId) {
              console.log('✅ Extracted user ID from ID token:', userId);
            } else {
              console.warn('⚠️ No sub claim found in ID token');
            }
          } catch (err) {
            console.warn('Failed to get ID token claims:', err);
          }
        }

        const didcommResponse = await didcommClient.ingestFile(file, entityId, userId);
        setProgress(100);
        
        // Type assertion here is safer now that we share types
        response = {
          hash: didcommResponse.hash,
          flags: didcommResponse.flags as RiskFlag[] | undefined,
          error: didcommResponse.error,
          anonCredsOffer: didcommResponse.anonCredsOffer,
        } as UploadResult & { anonCredsOffer?: Record<string, unknown> };
      } else {
        // Use presigned URL for direct S3 upload (avoids body size limits)
        console.log('Using presigned S3 upload');
        const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
        
        // Step 1: Request presigned upload URL
        setProgress(10);
        const presignResponse = await fetch(`${baseUrl}/api/v1/upload/presign`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true'
          },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            contentLength: file.size,
            expiresIn: 3600
          })
        });

        if (!presignResponse.ok) {
          const errorData = await presignResponse.json();
          throw new Error(errorData.error || 'Failed to get upload URL');
        }

        const { uploadUrl, objectKey } = await presignResponse.json();
        console.log('📤 Got presigned URL, uploading to S3...');

        // Step 2: Upload directly to S3 using presigned URL
        setProgress(20);
        const uploadXhr = new XMLHttpRequest();
        
        uploadXhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            // Map upload progress to 20-90% (reserve 10% for processing)
            const uploadPercent = (e.loaded / e.total) * 70; // 70% of total progress
            setProgress(Math.round(20 + uploadPercent));
          }
        });

        await new Promise<void>((resolve, reject) => {
          uploadXhr.addEventListener('load', () => {
            if (uploadXhr.status >= 200 && uploadXhr.status < 300) {
              console.log('✅ File uploaded to S3');
              resolve();
            } else {
              reject(new Error(`S3 upload failed: ${uploadXhr.status}`));
            }
          });
          uploadXhr.addEventListener('error', () => reject(new Error('S3 upload network error')));
          uploadXhr.addEventListener('timeout', () => reject(new Error('S3 upload timeout')));
          
          uploadXhr.open('PUT', uploadUrl);
          uploadXhr.setRequestHeader('Content-Type', file.type);
          uploadXhr.timeout = 300000; // 5 minute timeout for large files
          uploadXhr.send(file);
        });

        // Step 3: Notify backend to process the uploaded file
        setProgress(90);
        console.log('📤 Notifying backend to process uploaded file...');
        const completeResponse = await fetch(`${baseUrl}/api/v1/upload/complete`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true'
          },
          body: JSON.stringify({
            objectKey,
            entityId: isAuthenticated && didcommClient?.getClientDid()
              ? didcommClient.getClientDid()!
              : 'did:key:z6Mkanonymous', // Ephemeral did:key for anonymous users
            clientC2paHash: c2paData.c2paHash
          })
        });

        if (!completeResponse.ok) {
          const errorData = await completeResponse.json();
          throw new Error(errorData.error || 'Failed to process uploaded file');
        }

        setProgress(100);
        response = await completeResponse.json();
      }

      // Add authentication flag if user is not authenticated
      const flags: RiskFlag[] = (response.flags || []) as unknown as RiskFlag[];
      if (!isAuthenticated) {
        flags.push({
          flagId: 'user_unauthenticated',
          severity: 'medium',
          category: 'identity',
          details: 'Content uploaded by anonymous user without OAuth authentication.',
        } as unknown as RiskFlag);
      }

      setResult({
        ...response,
        flags: flags as unknown as typeof response.flags,
        previewUrl: objectUrl,
      } as UploadResult & { previewUrl?: string });
      
      // Debug: Log response to help diagnose missing hash
      if (!response.hash) {
        console.warn('⚠️ Upload response missing hash:', response);
      }
      
      if (response.hash) {
        // Optional: auto-navigate or show link
        // navigate(`/verify/${response.hash}`); 
      }
    } catch (error: unknown) {
      console.error('Upload failed:', error);
      setResult({
        error: error instanceof Error ? error.message : 'Upload failed',
        previewUrl: objectUrl,
      });
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
            <Typography variant="h4" component="h1">
              {engineName}
            </Typography>
            {didcommReady && (
              <Chip icon={<Lock />} label="Encrypted" color="success" size="small" />
            )}
          </Box>
          <Typography variant="body2" color="text.secondary">
            Upload content to generate a Proof-of-Upload credential
          </Typography>
        </Box>
        <Box>
          <UserMenu 
            onSignIn={() => signIn(`${window.location.origin}/auth/callback`)}
          />
        </Box>
      </Box>

      <Box sx={{ mt: 4 }}>
        {!didcommReady && (
          <Alert
            severity={didcommError ? 'error' : 'warning'}
            sx={{ mb: 2 }}
          >
            {didcommError ? (
              <>
                Failed to initialize DIDComm: {didcommError}
                <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                  Falling back to HTTP (unencrypted)
                </Typography>
              </>
            ) : (
              '🔐 Initializing secure DIDComm messaging...'
            )}
          </Alert>
        )}
        {didcommReady && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Secure DIDComm messaging enabled
            {didcommClient && (
              <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                Client DID: <code>{didcommClient.getClientDid()?.substring(0, 30)}...</code>
              </Typography>
            )}
          </Alert>
        )}
        
        <Alert severity="info" sx={{ mb: 2 }} icon={<Info />}>
          <Typography variant="body2" sx={{ fontWeight: 'medium', mb: 0.5 }}>
            Supported File Types for C2PA Signing
          </Typography>
          <Typography variant="caption" component="div">
            <strong>Images:</strong> JPEG, PNG, TIFF, AVIF, HEIF/HEIC, WebP<br />
            <strong>Videos:</strong> MP4, MOV, AVI<br />
            <strong>Documents:</strong> PDF<br />
            <strong>Audio:</strong> MP3, WAV, FLAC
          </Typography>
        </Alert>

        <Dropzone onFileSelected={handleFileSelected} disabled={loading || !didcommReady} />
        {previewUrl && (
          <PreviewPanel
            previewUrl={previewUrl}
            c2paData={c2paData}
            fileName={selectedFile?.name}
            riskFlags={result?.flags as RiskFlag[] | undefined}
            fileType={selectedFile?.type}
            formatSupport={result?.formatSupport}
            uploadHash={result?.hash}
          />
        )}
        
        {selectedFile && result && !loading && result.hash && (
          <>
            {/* Content Hash & Mnemonic Display */}
            <Paper
              elevation={2}
              sx={{
                mt: 3,
                p: 3,
                borderRadius: 2,
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                Content Identifier
              </Typography>
              
              {/* Hash Display */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                  SHA-256 Hash
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Chip
                    label={result.hash}
                    sx={{
                      fontFamily: 'monospace',
                      fontSize: '0.75rem',
                      maxWidth: '100%',
                      wordBreak: 'break-all',
                    }}
                  />
                  <IconButton
                    size="small"
                    onClick={() => {
                      navigator.clipboard.writeText(result.hash);
                      alert('Hash copied to clipboard!');
                    }}
                    title="Copy hash"
                  >
                    <ContentCopy fontSize="small" />
                  </IconButton>
                </Box>
              </Box>

              {/* Mnemonic Display */}
              <Box>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                  Mnemonic Phrase (24 words)
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <Paper
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      flex: 1,
                      minWidth: '200px',
                      bgcolor: 'action.hover',
                      borderRadius: 1,
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{
                        fontFamily: 'monospace',
                        fontSize: '0.85rem',
                        lineHeight: 1.6,
                        wordBreak: 'break-word',
                      }}
                    >
                      {hashToMnemonic(result.hash)}
                    </Typography>
                  </Paper>
                  <IconButton
                    size="small"
                    onClick={() => {
                      const mnemonic = hashToMnemonic(result.hash);
                      navigator.clipboard.writeText(mnemonic);
                      alert('Mnemonic phrase copied to clipboard!');
                    }}
                    title="Copy mnemonic"
                  >
                    <ContentCopy fontSize="small" />
                  </IconButton>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                  You can use this memorable phrase to identify and query this content instead of the hash.
                </Typography>
              </Box>
            </Paper>

            <Box sx={{ mt: 3, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Button
                variant="contained"
                color="primary"
                size="large"
                startIcon={<VerifiedUser />}
                onClick={() => navigate(`/verify/${result.hash}`)}
                sx={{ textTransform: 'none', px: 4 }}
              >
                View Verification Page
              </Button>
              <Box>
                <FeedbackWidget
                  type="general"
                  contextMetadata={{
                    assetHash: result.hash,
                    uploadComplete: true,
                    flags: result.flags,
                    formatSupport: result.formatSupport
                  }}
                />
              </Box>
            </Box>
          </>
        )}

        {selectedFile && result && !loading && result.hash && (
          <C2paSignPanel
            engineName={engineName} 
            file={selectedFile} 
            uploadHash={result.hash}
            isAuthenticated={isAuthenticated}
            onSignIn={() => signIn(`${window.location.origin}/auth/callback`)}
            onSignComplete={(res) => console.log('Signing complete', res)} 
          />
        )}
        
        {selectedFile && result && !loading && !result.hash && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            <Typography variant="body2">
              Unable to sign this file: upload hash not available. 
              {result.error && ` Error: ${result.error}`}
            </Typography>
          </Alert>
        )}

        {loading && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" align="center" sx={{ mb: 1 }}>
              {progress < 100 ? `Uploading... ${progress}%` : 'Processing...'}
            </Typography>
            <LinearProgress variant="determinate" value={progress} />
          </Box>
        )}
      </Box>
    </Container>
  );
};

