import React, { useMemo } from 'react';
import { Tabs, Tab, Box, Typography, Divider } from '@mui/material';
import Form from '@rjsf/mui';
import validator from '@rjsf/validator-ajv8';
import { BuilderComponent, BuilderPageOptions } from './types';
import { COMPONENT_MAP } from './componentSchemas';

interface Props {
  selected: BuilderComponent | null;
  pageOptions: BuilderPageOptions;
  onChangeComponent: (id: string, nextProps: any) => void;
  onChangePageOptions: (next: BuilderPageOptions) => void;
}

export const InspectorPanel: React.FC<Props> = ({
  selected,
  pageOptions,
  onChangeComponent,
  onChangePageOptions
}) => {
  const [tab, setTab] = React.useState(0);

  const compDef = useMemo(() => (selected ? COMPONENT_MAP[selected.type] : null), [selected]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth">
        <Tab label="Component" />
        <Tab label="Page" />
      </Tabs>

      {tab === 0 && (
        <Box>
          {selected && compDef ? (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {compDef.label} ({selected.type})
              </Typography>
              <Divider sx={{ mb: 2 }} />
              <Form
                schema={compDef.schema}
                uiSchema={compDef.uiSchema}
                formData={selected.props}
                validator={validator}
                showErrorList={false}
                liveValidate
                noHtml5Validate
                onChange={(e) => onChangeComponent(selected.id, e.formData)}
              />
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">Select a component to edit its properties.</Typography>
          )}
        </Box>
      )}

      {tab === 1 && (
        <Box>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>Page layout</Typography>
          <Divider sx={{ mb: 2 }} />
          <Form
            schema={{
              type: 'object',
              properties: {
                columns: { type: 'number', minimum: 1, maximum: 6, default: 2, title: 'Columns' },
                gap: { type: 'number', minimum: 0, maximum: 64, default: 16, title: 'Gap (px)' }
              }
            }}
            formData={pageOptions}
            validator={validator}
            noHtml5Validate
            liveValidate
            showErrorList={false}
            onChange={(e) => onChangePageOptions(e.formData)}
          />
        </Box>
      )}
    </Box>
  );
};


