/** Strict-mode JSON Schema helpers. */
export const S = {
  obj: (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties }),
  str: (description?: string) => ({ type: "string", ...(description ? { description } : {}) }),
  // Ranges go in the description and are enforced by the submit check: not every deployment accepts minimum/maximum.
  int: (description?: string) => ({ type: "integer", ...(description ? { description } : {}) }),
  bool: (description?: string) => ({ type: "boolean", ...(description ? { description } : {}) }),
  arr: (items: unknown, description?: string) => ({ type: "array", items, ...(description ? { description } : {}) }),
  enum: (values: readonly string[], description?: string) => ({ type: "string", enum: values, ...(description ? { description } : {}) }),
  none: () => ({ type: "object", additionalProperties: false, required: [], properties: {} }),
};
