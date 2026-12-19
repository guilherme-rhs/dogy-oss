import { UpdatablePage } from '@dogy/db/types/entity.types';

export type CoverFields = Pick<
  UpdatablePage,
  'coverPhoto' | 'coverPosition' | 'coverAttribution'
>;
