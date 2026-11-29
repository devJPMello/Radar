import type { ResumeContent } from '@radar/shared';
import type { ReactNode } from 'react';
import { Controller, type FieldPath, useFieldArray, useFormContext } from 'react-hook-form';

import { Button } from '../../ui/Button';
import { Field, TextArea } from '../../ui/Field';
import { LinesInput } from '../../ui/LinesInput';
import { TagInput } from '../../ui/TagInput';
import { newCertification, newEducation, newExperience, newProject, optional } from './resume-form';

type Path = FieldPath<ResumeContent>;
type ListName = 'experiences' | 'projects' | 'education' | 'certifications' | 'languages';

/** Registra um campo e devolve também a mensagem de erro dele. */
function useBinding() {
  const { register, getFieldState, formState } = useFormContext<ResumeContent>();
  return (name: Path, options?: Parameters<typeof register>[1]) => ({
    ...register(name, options),
    error: getFieldState(name, formState).error?.message,
  });
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-3 text-base font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

const Grid = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
);

interface ListProps<Name extends ListName | 'basics.links'> {
  name: Name;
  addLabel: string;
  itemLabel: string;
  create: () => unknown;
  children: (index: number) => ReactNode;
}

function List<Name extends ListName | 'basics.links'>({
  name,
  addLabel,
  itemLabel,
  create,
  children,
}: ListProps<Name>) {
  const { control } = useFormContext<ResumeContent>();
  // Os itens têm `id` próprio; o controle interno usa outra chave.
  const { fields, append, remove } = useFieldArray({ control, name, keyName: 'key' });

  return (
    <div className="space-y-3">
      {fields.map((field, index) => (
        <div key={field.key} className="space-y-3 rounded-lg border border-line p-4">
          {children(index)}
          <Button
            variant="ghost"
            aria-label={`Remover ${itemLabel} ${index + 1}`}
            onClick={() => remove(index)}
          >
            Remover
          </Button>
        </div>
      ))}
      <Button variant="secondary" onClick={() => append(create() as never)}>
        {addLabel}
      </Button>
    </div>
  );
}

function Tags({ name, label }: { name: Path; label: string }) {
  const { control } = useFormContext<ResumeContent>();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TagInput
          label={label}
          value={field.value as string[]}
          onChange={field.onChange}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

function Lines({ name, label }: { name: Path; label: string }) {
  const { control } = useFormContext<ResumeContent>();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <LinesInput
          label={label}
          value={field.value as string[]}
          onChange={field.onChange}
          error={fieldState.error?.message}
        />
      )}
    />
  );
}

const DATE_HINT = 'AAAA-MM ou AAAA';

export function BasicsSection() {
  const bind = useBinding();
  return (
    <Section title="Dados básicos">
      <Grid>
        <Field label="Nome" {...bind('basics.name', optional)} />
        <Field label="Título profissional" {...bind('basics.headline', optional)} />
        <Field label="E-mail" {...bind('basics.email', optional)} />
        <Field label="Telefone" {...bind('basics.phone', optional)} />
        <Field label="Local" {...bind('basics.location', optional)} />
      </Grid>
      <List
        name="basics.links"
        itemLabel="link"
        addLabel="Adicionar link"
        create={() => ({ label: '', url: '' })}
      >
        {(index) => (
          <Grid>
            <Field label="Nome do link" {...bind(`basics.links.${index}.label`)} />
            <Field label="Endereço" {...bind(`basics.links.${index}.url`)} />
          </Grid>
        )}
      </List>
      <TextArea label="Resumo" {...bind('summary', optional)} />
    </Section>
  );
}

export function SkillsSection() {
  return (
    <Section title="Habilidades">
      <Tags name="skills" label="Tecnologias e habilidades" />
    </Section>
  );
}

export function ExperiencesSection() {
  const bind = useBinding();
  const { register } = useFormContext<ResumeContent>();
  return (
    <Section title="Experiências">
      <List
        name="experiences"
        itemLabel="experiência"
        addLabel="Adicionar experiência"
        create={newExperience}
      >
        {(index) => (
          <>
            <Grid>
              <Field label="Cargo" {...bind(`experiences.${index}.role`)} />
              <Field label="Empresa" {...bind(`experiences.${index}.company`, optional)} />
              <Field
                label="Início"
                placeholder={DATE_HINT}
                {...bind(`experiences.${index}.startDate`, optional)}
              />
              <Field
                label="Fim"
                placeholder={DATE_HINT}
                {...bind(`experiences.${index}.endDate`, optional)}
              />
              <Field
                label="Local da experiência"
                {...bind(`experiences.${index}.location`, optional)}
              />
              <label className="flex items-center gap-2 self-end pb-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  {...register(`experiences.${index}.isCurrent`)}
                />
                Trabalho aqui atualmente
              </label>
            </Grid>
            <Lines name={`experiences.${index}.highlights`} label="Atividades e resultados" />
            <Tags name={`experiences.${index}.technologies`} label="Tecnologias usadas" />
          </>
        )}
      </List>
    </Section>
  );
}

export function ProjectsSection() {
  const bind = useBinding();
  return (
    <Section title="Projetos">
      <List name="projects" itemLabel="projeto" addLabel="Adicionar projeto" create={newProject}>
        {(index) => (
          <>
            <Grid>
              <Field label="Nome do projeto" {...bind(`projects.${index}.name`)} />
              <Field label="Link do projeto" {...bind(`projects.${index}.url`, optional)} />
            </Grid>
            <TextArea label="Descrição" {...bind(`projects.${index}.description`, optional)} />
            <Lines name={`projects.${index}.highlights`} label="Destaques" />
            <Tags name={`projects.${index}.technologies`} label="Tecnologias do projeto" />
          </>
        )}
      </List>
    </Section>
  );
}

export function EducationSection() {
  const bind = useBinding();
  return (
    <Section title="Formação">
      <List
        name="education"
        itemLabel="formação"
        addLabel="Adicionar formação"
        create={newEducation}
      >
        {(index) => (
          <Grid>
            <Field label="Instituição" {...bind(`education.${index}.institution`)} />
            <Field label="Grau" {...bind(`education.${index}.degree`, optional)} />
            <Field label="Curso" {...bind(`education.${index}.field`, optional)} />
            <Field
              label="Ano de início"
              placeholder={DATE_HINT}
              {...bind(`education.${index}.startDate`, optional)}
            />
            <Field
              label="Ano de conclusão"
              placeholder={DATE_HINT}
              {...bind(`education.${index}.endDate`, optional)}
            />
          </Grid>
        )}
      </List>
    </Section>
  );
}

export function CertificationsSection() {
  const bind = useBinding();
  return (
    <Section title="Certificações">
      <List
        name="certifications"
        itemLabel="certificação"
        addLabel="Adicionar certificação"
        create={newCertification}
      >
        {(index) => (
          <Grid>
            <Field label="Certificação" {...bind(`certifications.${index}.name`)} />
            <Field label="Emissor" {...bind(`certifications.${index}.issuer`, optional)} />
            <Field
              label="Data"
              placeholder={DATE_HINT}
              {...bind(`certifications.${index}.date`, optional)}
            />
          </Grid>
        )}
      </List>
    </Section>
  );
}

export function LanguagesSection() {
  const bind = useBinding();
  return (
    <Section title="Idiomas">
      <List
        name="languages"
        itemLabel="idioma"
        addLabel="Adicionar idioma"
        create={() => ({ name: '', level: null })}
      >
        {(index) => (
          <Grid>
            <Field label="Idioma" {...bind(`languages.${index}.name`)} />
            <Field label="Proficiência" {...bind(`languages.${index}.level`, optional)} />
          </Grid>
        )}
      </List>
    </Section>
  );
}
