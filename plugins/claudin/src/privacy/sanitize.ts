// Text that comes from outside (folder, extension or program name): no control characters
// and no line breaks, cut at the limit with an ellipsis (docs/08, section 2.3).

export const NAME_MAX = 60;

export function sanitizeText(text: string, max = NAME_MAX): string {
  const clean = text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1) + '…';
}
