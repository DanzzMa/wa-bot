function handleCalc(expr) {
  if (!expr) return 'Contoh: .calc 2+2*3';
  // sanitize: only allow numbers, operators, parens, spaces, dot
  if (!/^[\d+\-*/().%\s]+$/.test(expr)) return '❌ Ekspresi tidak valid.';
  try {
    const result = Function('"use strict"; return (' + expr + ')')();
    if (!isFinite(result)) return '❌ Hasil tidak valid.';
    return `🧮 ${expr} = ${result}`;
  } catch {
    return '❌ Ekspresi tidak valid.';
  }
}

module.exports = { handleCalc };
