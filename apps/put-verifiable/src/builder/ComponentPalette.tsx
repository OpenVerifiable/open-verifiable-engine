import React, { useMemo, useState } from 'react';
import { Box, List, ListItemButton, ListItemText, TextField, Stack, Button } from '@mui/material';
import { ComponentDef } from './componentSchemas';

interface Props {
  items: ComponentDef[];
  onQuickAdd: (type: string) => void;
}

export const ComponentPalette: React.FC<Props> = ({ items, onQuickAdd }) => {
  const [q, setQ] = useState('');
  const filtered = useMemo(
    () => items.filter(i => i.label.toLowerCase().includes(q.toLowerCase())),
    [items, q]
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TextField
        size="small"
        label="Search components"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <List dense sx={{ overflow: 'auto' }}>
        {filtered.map(item => (
          <ListItemButton
            key={item.type}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-builder-type', item.type);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onDoubleClick={() => onQuickAdd(item.type)}
          >
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ width: 1 }}>
              <ListItemText primary={item.label} secondary={item.type} />
              <Button size="small" variant="outlined" onClick={(e) => { e.stopPropagation(); onQuickAdd(item.type); }}>
                Add
              </Button>
            </Stack>
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ color: 'text.secondary', fontSize: 12 }}>
        Tip: Drag from here into the canvas center panel, or double-click to add.
      </Box>
    </Box>
  );
};


