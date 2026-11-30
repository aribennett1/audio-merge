import sharedMappings from './hebrew-mappings.json' with { type: 'json' };
// Semantic corrections only. Add phonetic overrides after listening acceptance.
export const pronunciationRules = [
  { from: 'Parshat Toldot', to: 'Parshas Toldos' },
  { from: 'Shnayim Mikra V\'Echad Targum', to: 'Shnayim Mikra V\'Echad Targum' },
  { from: 'שנים מקרא ואחד תרגום', to: "Shnayim Mikra V'Echad Targum" },
  { from: 'משנה ברורה', to: 'Mishnah Berurah' },
  { from: 'חפץ חיים', to: 'Chofetz Chaim' },
  { from: 'קידוש לבנה', to: 'Kiddush Levana' },
  { from: 'ראש חודש', to: 'Rosh Chodesh' },
  { from: 'יום טוב', to: 'Yom Tov' },
  { from: 'פרשת תולדות', to: 'Parshas Toldos' },
  { from: 'תפילת הדרך', to: 'Tefillas Haderech' },
  { from: 'שבת', to: 'Shabbos' }, { from: 'פסח', to: 'Pesach' },
  { from: 'חנוכה', to: 'Chanukah' }, { from: 'סוכות', to: 'Sukkos' },
  { from: 'שבועות', to: 'Shavuos' }, { from: 'גמרא', to: 'Gemara' },
  { from: 'הלכה', to: 'Halacha' }, { from: 'מוסר', to: 'Mussar' },
  { from: 'תפילה', to: 'Tefillah' }, { from: 'אמונה', to: 'Emunah' },
  { from: 'בטחון', to: 'Bitachon' }, { from: 'שהחיינו', to: 'Shehecheyanu' },
  { from: 'Parshat', to: 'Parshas' }, { from: 'Toldot', to: 'Toldos' },
  { from: 'Shabbat', to: 'Shabbos' }, { from: 'Sukkot', to: 'Sukkos' },
  { from: 'Shavuot', to: 'Shavuos' }, { from: 'Mitzvot', to: 'Mitzvos' },
  { from: 'Brachot', to: 'Brachos' }, { from: 'Hilchot', to: 'Hilchos' },
];
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function normalizePronunciation(text, rules = pronunciationRules, phonetic = false) {
  const sorted = [...rules].sort((a, b) => b.from.length - a.from.length);
  if (!sorted.length) return text.normalize('NFC');
  const replacements = new Map(sorted.map(r => [r.from.normalize('NFC').toLocaleLowerCase('en'), phonetic ? (r.phonetic ?? r.to) : r.to]));
  const pattern = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(?:${sorted.map(r => escape(r.from.normalize('NFC'))).join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
  return text.normalize('NFC').replace(pattern, (match, offset, source) => {
    const replacement = replacements.get(match.toLocaleLowerCase('en'));
    return replacement.endsWith('.') && source[offset + match.length] === '.' ? replacement.slice(0, -1) : replacement;
  });
}
export const containsHebrew = text => /\p{Script=Hebrew}/u.test(text);

// Semantic cleanup has already happened. Only apply explicitly configured
// phonetic overrides here; running semantic rules twice could chain replacements.
export function phoneticInput(text, rules = pronunciationRules) {
  const phoneticRules = rules.filter(rule => rule.phonetic !== undefined)
    .map(rule => ({ from: rule.to, to: rule.phonetic }));
  return normalizePronunciation(text, phoneticRules);
}

export function rulesWithMappings(localMappings = {}) {
  const rules = new Map(pronunciationRules.map(rule => [rule.from, rule]));
  for (const [from, to] of Object.entries({ ...localMappings, ...sharedMappings })) rules.set(from, { from, to });
  return [...rules.values()];
}

export const sharedHebrewMappings = sharedMappings;
