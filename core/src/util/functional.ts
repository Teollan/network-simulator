export const pick = <T extends object, K extends keyof T>(key: K): (obj: T) => T[K] => {
  return (obj: T) => obj[key];
};

export const exists = <T>(value: T): value is NonNullable<T> => {
  return value !== null && value !== undefined;
};

export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max);
};

export const constantly = <T>(value: T) => {
  return () => value;
};

export const identity = <T>(value: T): T => {
  return value;
};

export const by = <K extends PropertyKey>(key: K) => {
  return <T extends Record<K, number>>(a: T, b: T): number => (
    a[key] - b[key]
  );
};

export const count = <T>(predicate: (item: T) => boolean, iterable: Iterable<T>): number => {
  return [...iterable].filter(predicate).length;
};

export const not = <T>(predicate: (item: T) => boolean) => {
  return (item: T) => !predicate(item);
};

export const odd = (value: number): boolean => {
  return value % 2 === 1;
};

export const even = (value: number): boolean => {
  return value % 2 === 0;
};
