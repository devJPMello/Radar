import { HttpStatus, Injectable } from '@nestjs/common';
import type { Agenda, AgendaEvent, AgendaEventInput, AgendaQuery } from '@radar/shared';

import { ApiException } from '../common/errors/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { AGENDA_EVENT_INCLUDE, toAgendaEvent, toDate } from './agenda.mapper';

const notFound = (message: string) => new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', message);

/** Compromissos do usuário. Tudo é filtrado pelo dono. */
@Injectable()
export class AgendaService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, { from, to }: AgendaQuery): Promise<Agenda> {
    const events = await this.prisma.agendaEvent.findMany({
      where: { userId, date: { gte: toDate(from), lte: toDate(to) } },
      include: AGENDA_EVENT_INCLUDE,
      // No mesmo dia, o que é do dia todo vem primeiro.
      orderBy: [{ date: 'asc' }, { startTime: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
    });
    return { items: events.map(toAgendaEvent) };
  }

  async create(userId: string, input: AgendaEventInput): Promise<AgendaEvent> {
    await this.assertOwnApplication(userId, input.applicationId);
    const event = await this.prisma.agendaEvent.create({
      data: { ...input, userId, date: toDate(input.date) },
      include: AGENDA_EVENT_INCLUDE,
    });
    return toAgendaEvent(event);
  }

  async update(userId: string, id: string, input: AgendaEventInput): Promise<AgendaEvent> {
    await this.assertOwnApplication(userId, input.applicationId);
    const [event] = await this.prisma.agendaEvent.updateManyAndReturn({
      where: { id, userId },
      data: { ...input, date: toDate(input.date) },
      select: { id: true },
    });
    if (!event) throw notFound('Compromisso não encontrado');

    return toAgendaEvent(
      await this.prisma.agendaEvent.findUniqueOrThrow({
        where: { id },
        include: AGENDA_EVENT_INCLUDE,
      }),
    );
  }

  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.agendaEvent.deleteMany({ where: { id, userId } });
    if (!count) throw notFound('Compromisso não encontrado');
  }

  private async assertOwnApplication(userId: string, id: string | null): Promise<void> {
    if (!id) return;
    const found = await this.prisma.application.count({ where: { id, userId } });
    if (!found) throw notFound('Candidatura não encontrada');
  }
}
