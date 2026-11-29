import { type Preferences, preferencesSchema } from '@radar/shared';

import type { Profile as ProfileRow } from '../generated/prisma/client';

export function toPreferences(row: ProfileRow): Preferences {
  // O parse descarta as colunas que não são preferências.
  return preferencesSchema.parse(row);
}
