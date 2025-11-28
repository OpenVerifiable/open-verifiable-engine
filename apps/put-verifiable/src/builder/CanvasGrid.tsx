import React from 'react';
import { Box, IconButton, Paper, Stack, Tooltip } from '@mui/material';
import { ArrowUpward, ArrowDownward, DeleteOutline } from '@mui/icons-material';
import { BuilderComponent, BuilderPageOptions } from './types';
import { COMPONENT_MAP } from './componentSchemas';

interface Props {
  components: BuilderComponent[];
  selectedId: string | null;
  pageOptions: BuilderPageOptions;
  onSelect: (id: string | null) => void;
  onRemove: (id: string) => void;
  onReorder: (id: string, dir: 'up' | 'down') => void;
}

export const CanvasGrid: React.FC<Props> = ({
  components,
  selectedId,
  pageOptions,
  onSelect,
  onRemove,
  onReorder
}) => {
  const cols = Math.max(1, Math.min(6, pageOptions.columns || 2));
  const gap = pageOptions.gap ?? 16;

  return (
    <Box sx={{
      display: 'grid',
      gridTemplateColumns: `repeat(${cols}, 1fr)`,
      gap
    }}>
      {components.map((c, idx) => {
        const def = COMPONENT_MAP[c.type];
        return (
          <Paper
            key={c.id}
            variant={selectedId === c.id ? 'elevation' : 'outlined'}
            elevation={selectedId === c.id ? 4 : 0}
            onClick={() => onSelect(c.id)}
            sx={{
              p: 1.5,
              position: 'relative',
              outline: selectedId === c.id ? theme => `2px solid ${theme.palette.primary.main}` : 'none',
              cursor: 'pointer'
            }}
          >
            <Stack direction="row" spacing={0.5} sx={{ position: 'absolute', top: 4, right: 4 }}>
              <Tooltip title="Move up">
                <span>
                  <IconButton size="small" onClick={(e) => { e.stopPropagation(); onReorder(c.id, 'up'); }} disabled={idx === 0}>
                    <ArrowUpward fontSize="inherit" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Move down">
                <span>
                  <IconButton size="small" onClick={(e) => { e.stopPropagation(); onReorder(c.id, 'down'); }} disabled={idx === components.length - 1}>
                    <ArrowDownward fontSize="inherit" />
                  </IconButton>
                </span>
              </Tooltip>
              <Tooltip title="Remove">
                <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); onRemove(c.id); }}>
                  <DeleteOutline fontSize="inherit" />
                </IconButton>
              </Tooltip>
            </Stack>
            <Box sx={{ pointerEvents: 'none' }}>
              {def?.renderPreview ? def.renderPreview(c.props) : null}
            </Box>
          </Paper>
        );
      })}
      {components.length === 0 && (
        <Box
          sx={{
            gridColumn: `span ${cols}`,
            border: '1px dashed',
            borderColor: 'divider',
            borderRadius: 1,
            p: 4,
            textAlign: 'center',
            color: 'text.secondary'
          }}
        >
          Drag components here from the left palette, or double-click a palette item to add.
        </Box>
      )}
    </Box>
  );
};


