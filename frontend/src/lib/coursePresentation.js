export function courseTone(subject) {
  return [...String(subject.id ?? subject.code ?? subject.name ?? "")].reduce(
    (tone, character) => (tone * 31 + character.charCodeAt(0)) % 3,
    0,
  );
}

export function percent(done, total) {
  return total ? Math.round((done / total) * 100) : 0;
}
