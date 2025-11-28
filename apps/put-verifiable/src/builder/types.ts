export type BuilderComponentType = 'text' | 'button' | 'image' | 'divider' | 'card';

export interface BuilderComponent {
  id: string;
  type: BuilderComponentType | string;
  props: any;
}

export interface BuilderPageOptions {
  columns: number;
  gap: number; // px
}


