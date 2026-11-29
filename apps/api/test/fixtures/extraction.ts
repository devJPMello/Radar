import type { Extraction } from '../../src/resumes/extraction/extraction.schema';

/** O que a IA responderia para um currículo fictício. */
export const extractionFixture: Extraction = {
  isResume: true,
  basics: {
    name: 'Marina Teste da Silva',
    headline: 'Desenvolvedora Full Stack Júnior',
    email: 'marina.teste@example.com',
    phone: '(11) 90000-0000',
    location: 'São Paulo, SP',
    links: [{ label: 'GitHub', url: 'https://github.com/marina-teste' }],
  },
  summary: 'Desenvolvedora com foco em aplicações web.',
  skills: ['TypeScript', 'React', 'Node.js'],
  experiences: [
    {
      company: 'Empresa Fictícia',
      role: 'Estagiária de Desenvolvimento',
      location: null,
      startDate: '2025-02',
      endDate: null,
      isCurrent: true,
      highlights: ['Desenvolveu telas em React'],
      technologies: ['React', 'TypeScript'],
    },
  ],
  projects: [
    {
      name: 'Agenda',
      description: 'API de agendamentos',
      url: null,
      highlights: [],
      technologies: ['Node.js'],
    },
  ],
  education: [
    {
      institution: 'Faculdade Exemplo',
      degree: 'Tecnólogo',
      field: 'Análise e Desenvolvimento de Sistemas',
      startDate: '2024',
      endDate: '2026',
    },
  ],
  certifications: [],
  languages: [{ name: 'Português', level: 'Nativo' }],
};
