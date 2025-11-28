import React, { useMemo, useState, useCallback } from 'react';
import { Box, Grid, Paper, Stack, Button, Typography } from '@mui/material';
import { ComponentPalette } from '../builder/ComponentPalette';
import { CanvasGrid } from '../builder/CanvasGrid';
import { InspectorPanel } from '../builder/InspectorPanel';
import { BuilderComponent, BuilderPageOptions } from '../builder/types';
import { COMPONENTS, createDefaultComponent } from '../builder/componentSchemas';

export const BuilderPage: React.FC = () => {
  const [components, setComponents] = useState<BuilderComponent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageOptions, setPageOptions] = useState<BuilderPageOptions>({
    columns: 2,
    gap: 16
  });

  const selected = useMemo(
    () => components.find(c => c.id === selectedId) || null,
    [components, selectedId]
  );

  const handleAdd = useCallback((type: string) => {
    const comp = createDefaultComponent(type);
    setComponents(prev => [...prev, comp]);
    setSelectedId(comp.id);
  }, []);

  const handleDropAdd = useCallback((type: string) => {
    handleAdd(type);
  }, [handleAdd]);

  const handleUpdateComponent = useCallback((id: string, nextProps: any) => {
    setComponents(prev => prev.map(c => c.id === id ? { ...c, props: nextProps } : c));
  }, []);

  const handleRemove = useCallback((id: string) => {
    setComponents(prev => prev.filter(c => c.id !== id));
    setSelectedId(prev => (prev === id ? null : prev));
  }, []);

  const handleReorder = useCallback((id: string, dir: 'up' | 'down') => {
    setComponents(prev => {
      const index = prev.findIndex(c => c.id === id);
      if (index === -1) return prev;
      const next = [...prev];
      const swapIndex = dir === 'up' ? index - 1 : index + 1;
      if (swapIndex < 0 || swapIndex >= next.length) return prev;
      [next[index], next[swapIndex]] = [next[swapIndex], next[index]];
      return next;
    });
  }, []);

  const exportJson = useCallback(() => {
    const payload = {
      kind: 'builder.page.v1',
      options: pageOptions,
      components: components.map(({ id, type, props }) => ({ id, type, props }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'page.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [components, pageOptions]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h5">Page Builder</Typography>
        <Stack direction="row" gap={1}>
          <Button variant="outlined" onClick={() => setComponents([])}>Clear</Button>
          <Button variant="contained" onClick={exportJson}>Export JSON</Button>
        </Stack>
      </Stack>

      <Grid container spacing={2}>
        <Grid item xs={12} md={3} lg={3}>
          <Paper variant="outlined" sx={{ p: 2, height: 'calc(100vh - 200px)', overflow: 'auto' }}>
            <ComponentPalette
              items={COMPONENTS}
              onQuickAdd={handleAdd}
            />
          </Paper>
        </Grid>

        <Grid item xs={12} md={6} lg={6}>
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              height: 'calc(100vh - 200px)',
              overflow: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 2
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const type = e.dataTransfer.getData('application/x-builder-type');
              if (type) handleDropAdd(type);
            }}
          >
            <CanvasGrid
              components={components}
              selectedId={selectedId}
              pageOptions={pageOptions}
              onSelect={setSelectedId}
              onRemove={handleRemove}
              onReorder={handleReorder}
            />
          </Paper>
        </Grid>

        <Grid item xs={12} md={3} lg={3}>
          <Paper variant="outlined" sx={{ p: 2, height: 'calc(100vh - 200px)', overflow: 'auto' }}>
            <InspectorPanel
              selected={selected}
              pageOptions={pageOptions}
              onChangeComponent={(id, props) => handleUpdateComponent(id, props)}
              onChangePageOptions={setPageOptions}
            />
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};


