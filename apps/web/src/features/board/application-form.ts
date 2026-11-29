import {
  type ApplicationDetail,
  closedReasonSchema,
  type UpdateApplicationInput,
} from '@radar/shared';

const pad = (value: number) => String(value).padStart(2, '0');

/** Data local no formato de um campo `date`. */
export function toDateInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return `${toDateInput(iso)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Meio-dia local: a data não muda de dia em outro fuso. */
function fromDateInput(value: string): string | null {
  return value ? new Date(`${value}T12:00`).toISOString() : null;
}

export function toFormValues(application: ApplicationDetail) {
  return {
    notes: application.notes ?? '',
    recruiterName: application.recruiterName ?? '',
    recruiterContact: application.recruiterContact ?? '',
    appliedAt: toDateInput(application.appliedAt),
    nextStepAt: toDateTimeInput(application.nextStepAt),
    resumeVersionId: application.resumeVersion?.id ?? '',
    closedReason: application.closedReason ?? '',
  };
}

export type ApplicationFormValues = ReturnType<typeof toFormValues>;

/** Envia só o que mudou, para não reescrever horários que a pessoa não editou. */
export function toUpdate(
  initial: ApplicationFormValues,
  values: ApplicationFormValues,
): UpdateApplicationInput {
  const changed = (key: keyof ApplicationFormValues) => values[key] !== initial[key];
  const update: UpdateApplicationInput = {};

  if (changed('notes')) update.notes = values.notes || null;
  if (changed('recruiterName')) update.recruiterName = values.recruiterName || null;
  if (changed('recruiterContact')) update.recruiterContact = values.recruiterContact || null;
  if (changed('appliedAt')) update.appliedAt = fromDateInput(values.appliedAt);
  if (changed('nextStepAt')) {
    update.nextStepAt = values.nextStepAt ? new Date(values.nextStepAt).toISOString() : null;
  }
  if (changed('resumeVersionId')) update.resumeVersionId = values.resumeVersionId || null;
  if (changed('closedReason')) {
    update.closedReason = closedReasonSchema.safeParse(values.closedReason).data ?? null;
  }
  return update;
}
