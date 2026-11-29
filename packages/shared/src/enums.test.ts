import { describe, expect, it } from 'vitest';

import { applicationStageSchema } from './enums';

describe('applicationStageSchema', () => {
  it('mantém a ordem das colunas do kanban', () => {
    expect(applicationStageSchema.options).toEqual([
      'SAVED',
      'APPLIED',
      'INTERVIEW',
      'TECHNICAL_TEST',
      'OFFER',
      'CLOSED',
    ]);
  });

  it('rejeita etapas desconhecidas', () => {
    expect(applicationStageSchema.safeParse('GHOSTED').success).toBe(false);
  });
});
