export function mergeVisibleColumns(savedColumns, defaultColumns, validColumns = defaultColumns) {
  const validSaved = Array.isArray(savedColumns)
    ? [...new Set(savedColumns.filter((key) => validColumns.includes(key)))]
    : [];

  const next = [...validSaved];
  for (const key of defaultColumns) {
    if (!next.includes(key)) next.push(key);
  }

  return next;
}
