// Remove complete, recognizable calendar dates, not isolated numbers or years.
// Dates are validated so ranges and references such as 2026-25-40 survive.
function validDate(year, month, day) {
  if (year < 1900 || year > 2099 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}
function referenceBefore(text, offset) {
  return /\b(?:part|daf|chapter|siman|perek|section)\s*$/i.test(text.slice(0, offset).replace(/_/g, ' '));
}
const yearValue = value => value.length === 2 ? 2000 + Number(value) : Number(value);
const monthNames = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
export function stripRecordingDates(text) {
  // Year-first numeric dates, including compact YYYYMMDD and separated dates.
  text = text.replace(/(?<![\p{L}\p{N}])((?:19|20)\d{2})([-_./\s])(\d{1,2})\2(\d{1,2})(?![\p{L}\p{N}])/gu,
    (match, year, separator, month, day, offset, source) => !referenceBefore(source, offset) && validDate(Number(year), Number(month), Number(day)) ? '' : match);
  text = text.replace(/(?<![\p{L}\p{N}])((?:19|20)\d{2})(\d{2})(\d{2})(?![\p{L}\p{N}])/gu,
    (match, year, month, day, offset, source) => !referenceBefore(source, offset) && validDate(Number(year), Number(month), Number(day)) ? '' : match);
  // Month/day/year and day/month/year. For removal their ambiguity is harmless:
  // at least one interpretation must be an actual calendar date.
  text = text.replace(/(?<![\p{L}\p{N}])(\d{1,2})([-_./])(\d{1,2})\2((?:19|20)\d{2}|\d{2})(?![\p{L}\p{N}])/gu,
    (match, first, separator, second, year, offset, source) => {
      const valid = validDate(yearValue(year), Number(first), Number(second)) || validDate(yearValue(year), Number(second), Number(first));
      return valid && !referenceBefore(source, offset) ? '' : match;
    });
  // Written dates: October 13, 2026 and 13th October 2026 (with separator variants).
  const month = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
  const separator = '[\\s_-]+';
  const endYear = '((?:19|20)\\d{2})';
  const replace = (match, name, day, year, offset, source) => {
    const valid = validDate(Number(year), monthNames.indexOf(name.slice(0, 3).toLowerCase()) + 1, Number(day));
    return valid && !referenceBefore(source, offset) ? '' : match;
  };
  text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${month}${separator}(\\d{1,2})(?:st|nd|rd|th)?[,]?${separator}${endYear}(?![\\p{L}\\p{N}])`, 'giu'), replace);
  text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2})(?:st|nd|rd|th)?${separator}${month}[,]?${separator}${endYear}(?![\\p{L}\\p{N}])`, 'giu'),
    (match, day, name, year, offset, source) => replace(match, name, day, year, offset, source));
  return text;
}
