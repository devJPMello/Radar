import { z } from 'zod';

import { extractionSchema } from './extraction.schema';

interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
}

/** Percorre o schema e devolve todos os objetos que ele descreve. */
function objects(schema: JsonSchema): JsonSchema[] {
  const children = [
    ...Object.values(schema.properties ?? {}),
    ...(schema.anyOf ?? []),
    ...(schema.items ? [schema.items] : []),
  ];
  return [...(schema.type === 'object' ? [schema] : []), ...children.flatMap(objects)];
}

describe('extractionSchema', () => {
  // Exigência da saída estruturada estrita da OpenAI.
  it('tem todos os campos obrigatórios e não aceita campos extras', () => {
    const found = objects(z.toJSONSchema(extractionSchema) as JsonSchema);

    expect(found.length).toBeGreaterThan(5);
    for (const object of found) {
      expect(object.additionalProperties).toBe(false);
      expect(object.required).toEqual(Object.keys(object.properties!));
    }
  });
});
