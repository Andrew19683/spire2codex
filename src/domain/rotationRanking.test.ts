import { expect, it } from "vitest";
import { rankCharacters } from "./rotationRanking";

it("ranks proven results above or below single games and leaves unplayed heroes last", () => {
  const rows = [[0, 0], [1, 1], [0, 1], [99, 100], [3, 20]].map(([wins, attempts]) => ({ wins, attempts }));
  const result = rankCharacters(rows);
  expect(result.characterStats).toEqual([rows[3], rows[1], rows[2], rows[4], rows[0]]);
  expect(result.best).toEqual(rows[3]);
  expect(result.hardest).toEqual(rows[4]);
});
