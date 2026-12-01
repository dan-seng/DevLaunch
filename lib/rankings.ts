export const ACTIVITY_POINTS = 25;

// Input is sorted by descending score. Competition ranking: 1, 1, 3.
export function ranked<T extends { score: number }>(rows: T[]) {
  let rank = 0;
  return rows.map((row, index) => {
    if (!index || row.score !== rows[index - 1].score) rank = index + 1;
    return { ...row, rank };
  });
}
