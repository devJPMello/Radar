import { describe, expect, it } from 'vitest';

import { application } from '../../test/fixtures';
import { toDateInput, toFormValues, toUpdate } from './application-form';

describe('formulário da candidatura', () => {
  const initial = toFormValues(
    application({ appliedAt: '2026-11-10T15:30:00.000Z', notes: 'antes' }),
  );

  it('não envia nada quando nada muda', () => {
    expect(toUpdate(initial, { ...initial })).toEqual({});
  });

  it('apaga campos esvaziados', () => {
    expect(toUpdate(initial, { ...initial, notes: '', appliedAt: '' })).toEqual({
      notes: null,
      appliedAt: null,
    });
  });

  it('mantém o dia escolhido ao converter a data', () => {
    const { appliedAt } = toUpdate(initial, { ...initial, appliedAt: '2026-12-01' });

    expect(toDateInput(appliedAt!)).toBe('2026-12-01');
  });
});
