import React from 'react';
import { RJSFSchema, UiSchema } from '@rjsf/utils';
import { Box, Button, Card, CardContent, CardMedia, Divider, Typography } from '@mui/material';
import { BuilderComponent, BuilderComponentType } from './types';

export interface ComponentDef {
  type: BuilderComponentType | string;
  label: string;
  icon?: React.ReactNode;
  schema: RJSFSchema;
  uiSchema?: UiSchema;
  defaultProps: any;
  renderPreview: (props: any) => React.ReactNode;
}

const genId = () => (crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

export const COMPONENTS: ComponentDef[] = [
  {
    type: 'text',
    label: 'Text',
    schema: {
      type: 'object',
      properties: {
        variant: { type: 'string', enum: ['h1','h2','h3','h4','h5','h6','subtitle1','subtitle2','body1','body2','caption','overline'], default: 'h5', title: 'Variant' },
        align: { type: 'string', enum: ['inherit', 'left','center','right','justify'], default: 'inherit', title: 'Align' },
        text: { type: 'string', title: 'Text', default: 'Hello world' },
        gutterBottom: { type: 'boolean', default: true, title: 'Gutter bottom' }
      },
      required: ['text']
    },
    defaultProps: { variant: 'h5', align: 'inherit', text: 'Hello world', gutterBottom: true },
    renderPreview: (p) => (
      <Typography variant={p.variant} align={p.align} gutterBottom={!!p.gutterBottom}>
        {p.text}
      </Typography>
    )
  },
  {
    type: 'button',
    label: 'Button',
    schema: {
      type: 'object',
      properties: {
        label: { type: 'string', default: 'Click me' },
        variant: { type: 'string', enum: ['contained','outlined','text'], default: 'contained' },
        color: { type: 'string', enum: ['primary','secondary','success','warning','info','error','inherit'], default: 'primary' },
        href: { type: 'string', title: 'Href (optional)' }
      },
      required: ['label','variant','color']
    },
    defaultProps: { label: 'Click me', variant: 'contained', color: 'primary', href: '' },
    renderPreview: (p) => (
      <Button variant={p.variant} color={p.color} href={p.href || undefined}>
        {p.label}
      </Button>
    )
  },
  {
    type: 'image',
    label: 'Image',
    schema: {
      type: 'object',
      properties: {
        src: { type: 'string', title: 'Source URL', default: 'https://picsum.photos/800/400' },
        alt: { type: 'string', title: 'Alt text', default: 'Image' },
        height: { type: 'number', title: 'Height (px)', default: 200 },
        radius: { type: 'number', title: 'Border radius (px)', default: 8 }
      },
      required: ['src']
    },
    defaultProps: { src: 'https://picsum.photos/800/400', alt: 'Image', height: 200, radius: 8 },
    renderPreview: (p) => (
      <Box sx={{ borderRadius: p.radius, overflow: 'hidden' }}>
        <CardMedia component="img" src={p.src} alt={p.alt} sx={{ height: p.height, width: '100%', objectFit: 'cover' }} />
      </Box>
    )
  },
  {
    type: 'divider',
    label: 'Divider',
    schema: {
      type: 'object',
      properties: {
        text: { type: 'string', title: 'Label (optional)' },
        variant: { type: 'string', enum: ['fullWidth','inset','middle'], default: 'fullWidth' }
      }
    },
    defaultProps: { text: '', variant: 'fullWidth' },
    renderPreview: (p) => (
      <Divider variant={p.variant} sx={{ my: 1 }}>
        {p.text || null}
      </Divider>
    )
  },
  {
    type: 'card',
    label: 'Card',
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string', default: 'Card title' },
        body: { type: 'string', default: 'Card content goes here.' },
        elevation: { type: 'number', default: 1, minimum: 0, maximum: 24 }
      },
      required: ['title','body']
    },
    defaultProps: { title: 'Card title', body: 'Card content goes here.', elevation: 1 },
    renderPreview: (p) => (
      <Card elevation={p.elevation}>
        <CardContent>
          <Typography variant="h6" gutterBottom>{p.title}</Typography>
          <Typography variant="body2" color="text.secondary">{p.body}</Typography>
        </CardContent>
      </Card>
    )
  }
];

export const COMPONENT_MAP = Object.fromEntries(COMPONENTS.map(c => [c.type, c])) as Record<string, ComponentDef>;

export const createDefaultComponent = (type: string): BuilderComponent => {
  const def = COMPONENT_MAP[type];
  return {
    id: genId(),
    type,
    props: def ? def.defaultProps : {}
  };
};


