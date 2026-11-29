import { z } from 'zod';

import { agendaEventKindSchema } from './enums';
import { optionalText } from './strings';

export const AGENDA_LIMITS = {
  title: 120,
  location: 300,
  notes: 5_000,
  /** Maior intervalo de uma consulta, em dias. */
  rangeDays: 366,
} as const;

const DAY_MS = 86_400_000;

/** Horário local, no formato 24 horas. */
export const agendaTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use um horário como 14:30');

/**
 * Data e horários são "de parede", sem fuso: 14:00 de uma terça continua sendo
 * 14:00 de terça em qualquer aparelho.
 */
export const agendaEventInputSchema = z
  .strictObject({
    title: z.string().trim().min(1, 'Informe um título').max(AGENDA_LIMITS.title),
    kind: agendaEventKindSchema,
    date: z.iso.date(),
    /** Nulo quando o compromisso é do dia todo. */
    startTime: agendaTimeSchema.nullable(),
    endTime: agendaTimeSchema.nullable(),
    /** Endereço, sala ou link da chamada. */
    location: optionalText(AGENDA_LIMITS.location),
    notes: optionalText(AGENDA_LIMITS.notes),
    /** Precisa ser uma candidatura do próprio usuário. */
    applicationId: z.uuid().nullable(),
  })
  .refine((event) => !event.endTime || event.startTime, {
    path: ['startTime'],
    message: 'Informe o início para usar um horário de término',
  })
  .refine((event) => !event.endTime || !event.startTime || event.endTime > event.startTime, {
    path: ['endTime'],
    message: 'O término precisa ser depois do início',
  });
export type AgendaEventInput = z.infer<typeof agendaEventInputSchema>;

export const agendaEventSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  kind: agendaEventKindSchema,
  date: z.iso.date(),
  startTime: z.string().nullable(),
  endTime: z.string().nullable(),
  location: z.string().nullable(),
  notes: z.string().nullable(),
  application: z
    .object({ id: z.uuid(), jobTitle: z.string(), company: z.string().nullable() })
    .nullable(),
});
export type AgendaEvent = z.infer<typeof agendaEventSchema>;

export const agendaSchema = z.object({ items: z.array(agendaEventSchema) });
export type Agenda = z.infer<typeof agendaSchema>;

/** Intervalo fechado: inclui os dois dias. */
export const agendaQuerySchema = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => to >= from, {
    path: ['to'],
    message: 'O fim não pode ser antes do começo',
  })
  .refine(
    ({ from, to }) => (Date.parse(to) - Date.parse(from)) / DAY_MS < AGENDA_LIMITS.rangeDays,
    { path: ['to'], message: `Consulte no máximo ${AGENDA_LIMITS.rangeDays} dias` },
  );
export type AgendaQuery = z.infer<typeof agendaQuerySchema>;
