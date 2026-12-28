// Results stay on this computer, but nothing private is written into them anyway.
const RULES = [
  [/eyJ[\w-]+\.[\w-]+\.[\w-]*/g, '[token]'],
  [/\b(Bearer)\s+\S+/gi, '$1 [token]'],
  [/([?#&](?:token|code|reference|trxref|signature|key)=)[^&#\s"']+/gi, '$1[hidden]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  [/\b[0-9a-f]{40,}\b/gi, '[secret]'],
  [/\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '$1'],
  [/(?<![\w₦.,])\+?\d(?:[\s()-]?\d){9,14}(?![\w.,]\d)/g, '[phone]'],
];

export function redact(value) {
  let text = typeof value === 'string' ? value : JSON.stringify(value) ?? '';
  for (const [pattern, replacement] of RULES) text = text.replace(pattern, replacement);
  return text.length > 400 ? `${text.slice(0, 400)}...` : text;
}
