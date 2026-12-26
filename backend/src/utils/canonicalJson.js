const { HttpError } = require('./errors');

function assertStorable(text) {
  if (text.includes('\u0000')) {
    throw new HttpError(400, 'Null characters are not allowed');
  }
}

// Same content gives the same string, whatever order the object keys arrive in
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.keys(value)
      .sort()
      .map((key) => {
        assertStorable(key);
        return `${JSON.stringify(key)}:${canonicalJson(value[key])}`;
      });
    return `{${entries.join(',')}}`;
  }
  if (typeof value === 'string') assertStorable(value);
  return JSON.stringify(value);
}

module.exports = canonicalJson;