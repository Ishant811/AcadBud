/** A deliberately conservative selector filter; dynamic families stay intact. */
export function sourceClassReferences(sources) {
  const used = new Set(sources.flatMap((source) => [...source.matchAll(/[_a-zA-Z][\w-]*/g)].map((match) => match[0])));
  used.add("sr-only"); // Retain the shared accessibility utility explicitly.
  const families = [...used].filter((word) => word.includes("-"));
  return { used, families };
}

export function selectorCanBeRetired(selector, { used, families }) {
  // Keep globals, IDs, attributes, escapes, nesting and functional pseudo-classes.
  // A class inside :not() is not evidence that the selector cannot match.
  if (/[:#[\\&]/.test(selector)) return false;
  const classes = [...selector.matchAll(/\.([_a-zA-Z][\w-]*)/g)].map((match) => match[1]);
  return classes.length > 0 && classes.every((name) => !used.has(name) && !families.some((family) => name.startsWith(family)));
}
