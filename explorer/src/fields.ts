/**
 * The machine-readable values of a page.
 *
 * A page writes each chain value as `<data value="raw" data-field="name">`.
 * The live check and the tests read them here and compare them with the
 * values of the getters.
 */

/** Every field of the markup, by name. A name that appears more than once keeps each value in order. */
export function fieldsOf(markup: string): Map<string, string[]> {
  const fields = new Map<string, string[]>();
  for (const found of markup.matchAll(/<data ([^>]*)>/g)) {
    const attributes = found[1] ?? "";
    const value = /(?:^| )value="([^"]*)"/.exec(attributes)?.[1];
    const name = /data-field="([^"]*)"/.exec(attributes)?.[1];
    if (value === undefined || name === undefined) {
      throw new Error(`a data element carries no value or no field name: ${found[0]}`);
    }
    fields.set(name, [...(fields.get(name) ?? []), value]);
  }
  return fields;
}

/** The one value of a field that must appear exactly once. */
export function single(fields: Map<string, string[]>, name: string): string {
  const values = fields.get(name) ?? [];
  if (values.length !== 1) {
    throw new Error(`the field ${name} appears ${values.length} times`);
  }
  return values[0] ?? "";
}
