// Shared by browser storage and the terminal importer. Mappings are data only.
export function validateMappings(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a JSON object mapping Hebrew phrases to English text.');
  if (Object.keys(value).length > 1000) throw new Error('A mapping file can contain at most 1,000 phrases.');
  const result = Object.create(null);
  for (const [key, replacement] of Object.entries(value)) {
    if (typeof replacement !== 'string') throw new Error('Every replacement must be text.');
    const from = key.normalize('NFC').replace(/\s+/gu, ' ').trim();
    const to = replacement.normalize('NFC').replace(/\s+/gu, ' ').trim();
    if (!/\p{Script=Hebrew}/u.test(from) || from.length > 500) throw new Error('Each key must be a Hebrew phrase of at most 500 characters.');
    if (!to || to.length > 1000 || /\p{Script=Hebrew}/u.test(to) || !/[\p{Script=Latin}\p{N}]/u.test(to)) throw new Error('Enter an English translation or transliteration, without Hebrew letters (up to 1,000 characters).');
    if (Object.hasOwn(result, from) && result[from] !== to) throw new Error(`Conflicting replacements for ${from}.`);
    result[from] = to;
  }
  return result;
}
export function mergeMappings(existing, incoming) {
  return validateMappings({ ...validateMappings(existing), ...validateMappings(incoming) });
}
export function unresolvedPhrases(text) {
  return [...new Set(text.match(/\p{Script=Hebrew}[\p{Script=Hebrew}\p{M}]*(?:[ \t]+\p{Script=Hebrew}[\p{Script=Hebrew}\p{M}]*)*/gu) || [])];
}
export function loadMappings(storage, key) {
  const saved = storage.getItem(key);
  return saved === null ? Object.create(null) : validateMappings(JSON.parse(saved));
}
export function serializeMappings(mappings) {
  return JSON.stringify(validateMappings(mappings), null, 2) + '\n';
}

// Published corrections are authoritative, while exports still contain only
// phrases learned in this browser (never the entire shared dictionary).
export function reconcilePublishedMappings(local, shared) {
  const result = validateMappings(local);
  const published = validateMappings(shared);
  for (const key of Object.keys(result)) if (Object.hasOwn(published, key)) result[key] = published[key];
  return result;
}
