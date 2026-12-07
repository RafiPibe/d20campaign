// Pure, so it can be tested with plain node.
type Row = { _id: string; value?: number; _creationTime: number };

// Highest first; rows with no number yet sit at the bottom in the order they were added.
export function sortTurns<T extends Row>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      (b.value ?? -Infinity) - (a.value ?? -Infinity) ||
      a._creationTime - b._creationTime,
  );
}

// Display order: whoever's turn it is on top, the rest following round the table.
export function turnOrder<T extends Row>(rows: T[], current?: string): T[] {
  const sorted = sortTurns(rows);
  const i = Math.max(
    0,
    sorted.findIndex((r) => r._id === current),
  );
  return [...sorted.slice(i), ...sorted.slice(0, i)];
}
