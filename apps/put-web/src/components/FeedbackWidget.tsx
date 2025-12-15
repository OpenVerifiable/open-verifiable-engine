import { useState, useCallback } from 'react';
import { Model } from 'survey-core';
import { Survey } from 'survey-react-ui';
import { Box, Dialog, DialogTitle, DialogContent, DialogActions, Button, Alert, IconButton, Fab } from '@mui/material';
import { Feedback as FeedbackIcon, Close } from '@mui/icons-material';
import { submitFeedback, type FeedbackSubmission, type FeedbackType } from '../api/feedback.js';
import { useLogto } from '@logto/react';
import 'survey-core/defaultV2.min.css';

export type FeedbackWidgetType = 'general' | 'bug' | 'feature' | 'verification';

interface FeedbackWidgetProps {
  /** Type of feedback widget to show */
  type?: FeedbackWidgetType;
  /** Context metadata to include with feedback */
  contextMetadata?: Record<string, unknown>;
  /** Whether to show as a floating button */
  floating?: boolean;
  /** Custom trigger element */
  trigger?: React.ReactNode;
  /** Callback when feedback is submitted */
  onSubmitted?: () => void;
}

/**
 * Get survey JSON based on feedback type
 */
function getSurveyJson(type: FeedbackWidgetType, contextMetadata?: Record<string, unknown>): Record<string, unknown> {
  const baseSurvey = {
    title: 'Feedback',
    description: 'Help us improve by sharing your feedback',
    showProgressBar: 'top',
    pages: []
  };

  switch (type) {
    case 'bug':
      return {
        ...baseSurvey,
        title: 'Report a Bug',
        description: 'Found something that\'s not working? Let us know!',
        pages: [{
          elements: [{
            type: 'text',
            name: 'title',
            title: 'Brief description of the bug',
            isRequired: true,
            maxLength: 200
          }, {
            type: 'comment',
            name: 'description',
            title: 'Detailed description',
            isRequired: true,
            maxLength: 2000
          }, {
            type: 'comment',
            name: 'steps',
            title: 'Steps to reproduce',
            description: 'Please describe the steps that led to this bug',
            maxLength: 1000
          }, {
            type: 'dropdown',
            name: 'severity',
            title: 'Severity',
            choices: [
              { value: 'low', text: 'Low - Minor issue, workaround available' },
              { value: 'medium', text: 'Medium - Affects functionality but not critical' },
              { value: 'high', text: 'High - Major issue, impacts core functionality' },
              { value: 'critical', text: 'Critical - System unusable or data loss risk' }
            ],
            defaultValue: 'medium'
          }, {
            type: 'text',
            name: 'browser',
            title: 'Browser and version (optional)',
            description: 'e.g., Chrome 120, Firefox 121',
            maxLength: 100
          }]
        }]
      };

    case 'feature':
      return {
        ...baseSurvey,
        title: 'Feature Request',
        description: 'Have an idea for a new feature? We\'d love to hear it!',
        pages: [{
          elements: [{
            type: 'text',
            name: 'title',
            title: 'Feature name',
            isRequired: true,
            maxLength: 200
          }, {
            type: 'comment',
            name: 'description',
            title: 'Describe the feature',
            isRequired: true,
            maxLength: 2000
          }, {
            type: 'comment',
            name: 'useCase',
            title: 'Use case',
            description: 'How would you use this feature?',
            maxLength: 1000
          }, {
            type: 'dropdown',
            name: 'priority',
            title: 'Priority',
            choices: [
              { value: 'low', text: 'Low - Nice to have' },
              { value: 'medium', text: 'Medium - Would be helpful' },
              { value: 'high', text: 'High - Important for my workflow' }
            ],
            defaultValue: 'medium'
          }]
        }]
      };

    case 'verification':
      return {
        ...baseSurvey,
        title: 'Verification Feedback',
        description: 'How was your verification experience?',
        pages: [{
          elements: [{
            type: 'radiogroup',
            name: 'satisfaction',
            title: 'How satisfied are you with the verification process?',
            isRequired: true,
            choices: [
              { value: 'very_satisfied', text: 'Very satisfied' },
              { value: 'satisfied', text: 'Satisfied' },
              { value: 'neutral', text: 'Neutral' },
              { value: 'dissatisfied', text: 'Dissatisfied' },
              { value: 'very_dissatisfied', text: 'Very dissatisfied' }
            ]
          }, {
            type: 'comment',
            name: 'description',
            title: 'Additional feedback',
            description: 'What worked well? What could be improved?',
            maxLength: 1000
          }, {
            type: 'checkbox',
            name: 'issues',
            title: 'Did you encounter any issues? (select all that apply)',
            choices: [
              { value: 'slow', text: 'Verification was too slow' },
              { value: 'unclear', text: 'Results were unclear' },
              { value: 'missing_info', text: 'Missing information' },
              { value: 'technical_error', text: 'Technical error' },
              { value: 'other', text: 'Other' }
            ]
          }]
        }]
      };

    case 'general':
    default:
      return {
        ...baseSurvey,
        title: 'General Feedback',
        description: 'Share your thoughts, suggestions, or questions',
        pages: [{
          elements: [{
            type: 'radiogroup',
            name: 'satisfaction',
            title: 'How satisfied are you with the service?',
            isRequired: true,
            choices: [
              { value: 'very_satisfied', text: 'Very satisfied' },
              { value: 'satisfied', text: 'Satisfied' },
              { value: 'neutral', text: 'Neutral' },
              { value: 'dissatisfied', text: 'Dissatisfied' },
              { value: 'very_dissatisfied', text: 'Very dissatisfied' }
            ]
          }, {
            type: 'text',
            name: 'title',
            title: 'Subject',
            isRequired: true,
            maxLength: 200
          }, {
            type: 'comment',
            name: 'description',
            title: 'Your feedback',
            isRequired: true,
            maxLength: 2000
          }]
        }]
      };
  }
}

/**
 * Convert survey data to feedback submission
 */
function surveyDataToFeedback(
  surveyData: Record<string, unknown>,
  type: FeedbackWidgetType,
  contextMetadata?: Record<string, unknown>
): FeedbackSubmission {
  const metadata: Record<string, unknown> = {
    ...contextMetadata,
    surveyData
  };

  let title = '';
  let description = '';
  let priority: 'low' | 'medium' | 'high' | 'critical' = 'medium';
  let category: string | undefined;

  switch (type) {
    case 'bug':
      title = (surveyData.title as string) || 'Bug Report';
      description = [
        surveyData.description,
        surveyData.steps && `Steps to reproduce:\n${surveyData.steps}`,
        surveyData.browser && `Browser: ${surveyData.browser}`
      ].filter(Boolean).join('\n\n');
      priority = (surveyData.severity as 'low' | 'medium' | 'high' | 'critical') || 'medium';
      category = 'bug';
      break;

    case 'feature':
      title = (surveyData.title as string) || 'Feature Request';
      description = [
        surveyData.description,
        surveyData.useCase && `Use case:\n${surveyData.useCase}`
      ].filter(Boolean).join('\n\n');
      priority = (surveyData.priority as 'low' | 'medium' | 'high') || 'medium';
      category = 'feature';
      break;

    case 'verification':
      title = 'Verification Feedback';
      description = [
        `Satisfaction: ${surveyData.satisfaction}`,
        surveyData.description,
        surveyData.issues && `Issues encountered: ${Array.isArray(surveyData.issues) ? surveyData.issues.join(', ') : surveyData.issues}`
      ].filter(Boolean).join('\n\n');
      category = 'verification';
      break;

    case 'general':
    default:
      title = (surveyData.title as string) || 'General Feedback';
      description = [
        `Satisfaction: ${surveyData.satisfaction}`,
        surveyData.description
      ].filter(Boolean).join('\n\n');
      category = 'general';
      break;
  }

  return {
    type: type === 'verification' ? 'verification' : type,
    title,
    description,
    category,
    priority,
    metadata
  };
}

export function FeedbackWidget({
  type = 'general',
  contextMetadata,
  floating = false,
  trigger,
  onSubmitted
}: FeedbackWidgetProps) {
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const { getAccessToken, isAuthenticated } = useLogto();

  const surveyJson = getSurveyJson(type, contextMetadata);
  const survey = new Model(surveyJson);

  const handleOpen = useCallback(() => {
    setOpen(true);
    setSubmitError(null);
    setSubmitSuccess(false);
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    setSubmitError(null);
    setSubmitSuccess(false);
    survey.clear();
  }, [survey]);

  const handleComplete = useCallback(async (sender: Model) => {
    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(false);

    try {
      const feedback = surveyDataToFeedback(sender.data, type, contextMetadata);
      
      // Get auth token if user is authenticated
      let authToken: string | null = null;
      if (isAuthenticated) {
        try {
          authToken = await getAccessToken() || null;
        } catch (err) {
          console.warn('Failed to get access token, submitting anonymously:', err);
        }
      }

      await submitFeedback(feedback, authToken);
      
      setSubmitSuccess(true);
      
      // Close after a short delay
      setTimeout(() => {
        handleClose();
        onSubmitted?.();
      }, 2000);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit feedback');
    } finally {
      setSubmitting(false);
    }
  }, [type, contextMetadata, isAuthenticated, getAccessToken, handleClose, onSubmitted]);

  survey.onComplete.add(handleComplete);

  const triggerElement = trigger || (
    floating ? (
      <Fab
        color="primary"
        aria-label="feedback"
        onClick={handleOpen}
        sx={{
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 1000
        }}
      >
        <FeedbackIcon />
      </Fab>
    ) : (
      <Button
        variant="outlined"
        startIcon={<FeedbackIcon />}
        onClick={handleOpen}
      >
        Feedback
      </Button>
    )
  );

  return (
    <>
      {triggerElement}
      <Dialog
        open={open}
        onClose={handleClose}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            '& .sv-root': {
              fontFamily: 'inherit'
            }
          }
        }}
      >
        <DialogTitle>
          <Box display="flex" justifyContent="space-between" alignItems="center">
            {surveyJson.title}
            <IconButton onClick={handleClose} size="small">
              <Close />
            </IconButton>
          </Box>
        </DialogTitle>
        <DialogContent>
          {submitSuccess && (
            <Alert severity="success" sx={{ mb: 2 }}>
              Thank you for your feedback! We appreciate your input.
            </Alert>
          )}
          {submitError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {submitError}
            </Alert>
          )}
          {!submitSuccess && (
            <Survey model={survey} />
          )}
        </DialogContent>
        {submitSuccess && (
          <DialogActions>
            <Button onClick={handleClose}>Close</Button>
          </DialogActions>
        )}
      </Dialog>
    </>
  );
}



