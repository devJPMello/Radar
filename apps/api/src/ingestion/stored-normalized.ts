import { z } from 'zod';

import { normalizedJobSchema } from '../sources/source-adapter';

/** O que fica em `job_postings.normalized`. */
export const storedNormalizedSchema = normalizedJobSchema.extend({
  /** Hash do payload que originou esta normalização. */
  sourceHash: z.string(),
});
export type StoredNormalized = z.infer<typeof storedNormalizedSchema>;
