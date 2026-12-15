const SEVERITY = { high: 0, medium: 1, low: 2 };

// Contradictions first, then by severity, then by id.
export function sortFindings(findings) {
  const rank = (f) => [f.kind === 'contradiction' ? 0 : 1, SEVERITY[f.severity]];
  return [...findings].sort((a, b) => {
    const [ka, sa] = rank(a);
    const [kb, sb] = rank(b);
    return ka - kb || sa - sb || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}

export function verdict(contradictions, gaps) {
  if (contradictions > 0) {
    return `Fix ${contradictions} contradiction${contradictions === 1 ? '' : 's'} before planning.`;
  }
  if (gaps > 0) return `Review ${gaps} gap${gaps === 1 ? '' : 's'} before planning.`;
  return 'No weak spots found.';
}
