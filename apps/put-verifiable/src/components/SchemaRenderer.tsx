import React, { useState, useEffect } from 'react';
import { Box, CircularProgress, Alert, Paper } from '@mui/material';
import Form from '@rjsf/mui';
import validator from '@rjsf/validator-ajv8';
import { RJSFSchema, UiSchema } from '@rjsf/utils';
import { useVerification } from './VerificationProvider';

interface SchemaRendererProps {
  schema: RJSFSchema;
  uiSchema?: UiSchema;
  data?: any;
  contentRef?: string;
  onDataChange?: (data: any) => void;
  readOnly?: boolean;
}

export const SchemaRenderer: React.FC<SchemaRendererProps> = ({
  schema,
  uiSchema,
  data,
  contentRef,
  onDataChange,
  readOnly = false,
}) => {
  const [formData, setFormData] = useState(data || {});
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const { verifyContentItem } = useVerification();

  // Verify content when contentRef or schema changes
  useEffect(() => {
    if (contentRef) {
      setIsVerifying(true);
      setVerificationError(null);
      
      verifyContentItem({ schema, data: formData, contentRef })
        .then((isValid) => {
          if (!isValid) {
            setVerificationError('Content verification failed. This content may have been tampered with.');
          }
        })
        .catch((error) => {
          setVerificationError(`Verification error: ${error.message}`);
        })
        .finally(() => {
          setIsVerifying(false);
        });
    }
  }, [contentRef, schema, verifyContentItem]);

  const handleFormChange = (event: any) => {
    const newData = event.formData;
    setFormData(newData);
    onDataChange?.(newData);
  };

  if (isVerifying) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: 200,
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (verificationError) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {verificationError}
      </Alert>
    );
  }

  return (
    <Paper elevation={1} sx={{ p: 3 }}>
      <Form
        schema={schema}
        uiSchema={uiSchema}
        formData={formData}
        onChange={handleFormChange}
        validator={validator}
        disabled={readOnly}
        showErrorList={false}
        liveValidate={true}
        noHtml5Validate={true}
      />
    </Paper>
  );
};
