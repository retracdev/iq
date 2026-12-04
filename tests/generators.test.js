// Run with `bun test`.
import { expect, test } from "bun:test";
import { createRandom } from "../js/random.js";
import { CATEGORIES, follows, scoreMemory, shapeId, showsEveryCube } from "../js/generators.js";
import { estimateIq } from "../js/score.js";

const RUNS = 300;
const make = (id, seed) => CATEGORIES.find((c) => c.id === id).generate(createRandom(seed));
const each = (id, check) => { for (let seed = 0; seed < RUNS; seed++) check(make(id, seed)); };

test("the same seed gives the same question", () => {
  for (const { id } of CATEGORIES) expect(make(id, 7)).toEqual(make(id, 7));
});

test("choice questions have four different options", () => {
  for (const id of ["pattern", "number", "spatial", "logic"]) {
    each(id, (q) => {
      expect(new Set(q.options.map((o) => JSON.stringify(o))).size).toBe(4);
      expect(q.options[q.answer]).toBeDefined();
    });
  }
});

test("the right tile completes every attribute's rule", () => {
  each("pattern", (q) => {
    const grid = [...q.cells, q.options[q.answer]];
    for (const name of ["shape", "count", "fill"]) {
      const lines = (cells) => cells.map((line) => new Set(line.map((i) => grid[i][name])).size);
      const rows = lines([[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
      const columns = lines([[0, 3, 6], [1, 4, 7], [2, 5, 8]]);
      for (const set of [rows, columns]) expect(new Set(set).size).toBe(1);
    }
  });
});

test("only the right spatial option is a rotation of the reference, and nothing is hidden", () => {
  each("spatial", (q) => {
    const target = shapeId(q.reference);
    q.options.forEach((o, i) => expect(shapeId(o) === target).toBe(i === q.answer));
    for (const cubes of [q.reference, ...q.options]) expect(showsEveryCube(cubes)).toBe(true);
    expect(q.options[q.answer]).not.toEqual(q.reference);
  });
}, 60000);

test("only the right conclusion follows from the statements", () => {
  each("logic", ({ logic: { premises, correct, wrong } }) => {
    expect(follows(premises, correct)).toBe(true);
    for (const c of wrong) expect(follows(premises, c)).toBe(false);
  });
});

test("number options are positive", () => {
  each("number", (q) => q.options.forEach((n) => expect(n).toBeGreaterThan(0)));
});

test("memory scoring respects order only when the question does", () => {
  const cells = [1, 2, 3];
  expect(scoreMemory({ ordered: false, cells }, [3, 2, 1]).right).toBe(3);
  expect(scoreMemory({ ordered: true, cells }, [3, 2, 1]).right).toBe(1);
});

test("scores rise with better answers and stay in a believable range", () => {
  const run = (n) => {
    const r = CATEGORIES.map(({ id }, i) => ({
      difficulty: make(id, 1).difficulty, guess: id === "memory" ? 0 : 0.25, credit: i < n ? 1 : 0,
    }));
    return estimateIq(r).iq;
  };
  const scores = [0, 1, 2, 3, 4, 5].map(run);
  console.log("IQ for 0 to 5 right:", scores.join(", "));
  expect(scores).toEqual([...scores].sort((a, b) => a - b));
  expect(scores[0]).toBeGreaterThan(70);
  expect(scores[5]).toBeLessThan(135);
});
