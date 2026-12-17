// Database ids are BigInt, which JSON cannot hold. One raw id left in a row fails the whole
// response, so rows that are spread into one go through here.

type JsonSafe<T> = T extends bigint
  ? string
  : T extends Date
    ? Date
    : T extends (infer U)[]
      ? JsonSafe<U>[]
      : T extends object
        ? { [K in keyof T]: JsonSafe<T[K]> }
        : T;

/** A copy of the value with every BigInt, at any depth, as text. */
export function bigintsToText<T>(value: T): JsonSafe<T> {
  if (typeof value === 'bigint') return value.toString() as JsonSafe<T>;
  if (Array.isArray(value)) return value.map(bigintsToText) as JsonSafe<T>;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, bigintsToText(v)])) as JsonSafe<T>;
  }
  return value as JsonSafe<T>;
}
