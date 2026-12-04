// Every generator takes a seeded random source and returns a question as plain data.
// Nothing here touches the page; render.js draws it.

// Shuffles the right answer in among the wrong ones.
function withOptions(random, question, correct, wrong) {
  const options = random.shuffle([correct, ...wrong]);
  return { ...question, options, answer: options.indexOf(correct) };
}

/* ---------- Pattern recognition: a 3x3 grid with one tile missing ---------- */

const PATTERN_RULES = {
  row: (r, c) => r,
  column: (r, c) => c,
  diagonal: (r, c) => (r + c) % 3,
  reverse: (r, c) => (r - c + 3) % 3,
};

export function patternQuestion(random) {
  const values = {
    shape: random.shuffle(["circle", "square", "triangle", "diamond"]).slice(0, 3),
    count: random.pick([[1, 2, 3], [3, 2, 1]]),
    fill: random.shuffle(["solid", "striped", "outline"]),
  };
  // Three different rules, so no attribute gives another one away.
  const rules = random.shuffle(Object.keys(PATTERN_RULES));
  const names = ["shape", "count", "fill"];
  const tile = (r, c) => Object.fromEntries(
    names.map((name, i) => [name, values[name][PATTERN_RULES[rules[i]](r, c)]]),
  );
  const cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push(tile(r, c));
  const correct = cells.pop();

  // Vary two attributes so each value shows up twice: the right tile can't be found by
  // counting which features are most common among the options.
  const [first, second] = random.shuffle(names).slice(0, 2).map((name) => (
    { name, other: random.pick(values[name].filter((v) => v !== correct[name])) }
  ));
  const wrong = [
    { ...correct, [first.name]: first.other },
    { ...correct, [second.name]: second.other },
    { ...correct, [first.name]: first.other, [second.name]: second.other },
  ];
  return withOptions(random, {
    category: "pattern", difficulty: 0.3, prompt: "Which tile completes the pattern?", cells,
  }, correct, wrong);
}

/* ---------- Numerical reasoning: what comes next ---------- */

const SEQUENCES = [
  // The gap between terms grows steadily.
  (random) => {
    let gap = random.int(2, 6);
    const step = random.int(2, 4);
    const terms = [random.int(1, 12)];
    while (terms.length < 6) { terms.push(terms.at(-1) + gap); gap += step; }
    return terms;
  },
  // Multiply, then add.
  (random) => {
    const add = random.pick([-1, 1, 2, 3]);
    const terms = [random.int(2, 5)];
    while (terms.length < 6) terms.push(terms.at(-1) * 2 + add);
    return terms;
  },
  // Each term is the sum of the two before it.
  (random) => {
    const terms = [random.int(1, 5), random.int(3, 9)];
    while (terms.length < 7) terms.push(terms.at(-1) + terms.at(-2));
    return terms;
  },
  // Two sequences taking turns.
  (random) => {
    const starts = [random.int(2, 15), random.int(20, 40)];
    const steps = [random.int(2, 7), -random.int(2, 5)];
    return Array.from({ length: 8 }, (_, i) => starts[i % 2] + steps[i % 2] * Math.floor(i / 2));
  },
];

export function numberQuestion(random) {
  const terms = random.pick(SEQUENCES)(random);
  const correct = terms.pop();
  const last = terms.at(-1);
  const near = [correct - 2, correct - 1, correct + 1, correct + 2, correct + 3, correct - 3];
  const tempting = [last + (last - terms.at(-2)), last + terms.at(-2)];
  const usable = (list) => list.filter((n) => n > 0 && n !== correct);
  const wrong = [...new Set([...usable(tempting).slice(0, 1), ...random.shuffle(usable(near))])].slice(0, 3);
  return withOptions(random, {
    category: "number", difficulty: 0, prompt: "Which number comes next?", terms,
  }, correct, wrong);
}

/* ---------- Spatial reasoning: the same shape, turned in 3D ---------- */

const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const add = (a, b) => a.map((n, i) => n + b[i]);
const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The 24 ways to turn a cube onto itself.
const ROTATIONS = AXES.flatMap((x) => (
  AXES.filter((y) => dot(x, y) === 0).map((y) => [x, y, cross(x, y)])
));
const turn = (cubes, rotation) => cubes.map((cube) => rotation.map((axis) => dot(axis, cube)));
const mirror = (cubes) => cubes.map(([x, y, z]) => [-x, y, z]);

function shapeKey(cubes) {
  const min = [0, 1, 2].map((i) => Math.min(...cubes.map((cube) => cube[i])));
  return cubes.map((cube) => cube.map((n, i) => n - min[i]).join()).sort().join(" ");
}
// Equal for two shapes exactly when one can be turned into the other.
export const shapeId = (cubes) => ROTATIONS.map((r) => shapeKey(turn(cubes, r))).sort()[0];

// The fixed camera every shape is drawn from.
const YAW = 35 * Math.PI / 180;
const PITCH = 28 * Math.PI / 180;
export function project([x, y, z]) {
  const px = x * Math.cos(YAW) + z * Math.sin(YAW);
  const pz = z * Math.cos(YAW) - x * Math.sin(YAW);
  return [px, -(y * Math.cos(PITCH) - pz * Math.sin(PITCH)), y * Math.sin(PITCH) + pz * Math.cos(PITCH)];
}

// The faces to draw, farthest first. Faces pointing away or against a neighbor are left out.
export function visibleFaces(cubes) {
  const taken = new Set(cubes.map(String));
  return [...cubes]
    .map((cube, index) => ({ cube, index, depth: project(cube)[2] }))
    .sort((a, b) => a.depth - b.depth)
    .flatMap(({ cube, index }, order) => AXES.flatMap((normal) => {
      if (project(normal)[2] <= 0 || taken.has(String(add(cube, normal)))) return [];
      const u = [normal[1], normal[2], normal[0]].map(Math.abs);
      const v = [normal[2], normal[0], normal[1]].map(Math.abs);
      const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => (
        project(cube.map((n, i) => n + (normal[i] + s * u[i] + t * v[i]) / 2)).slice(0, 2)
      ));
      return [{ index, order, points, axis: normal.findIndex((n) => n !== 0) }];
    }));
}

const centerOf = (points) => [0, 1].map((i) => points.reduce((sum, p) => sum + p[i], 0) / points.length);
function contains(points, [x, y]) {
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  });
  return sides.every((s) => s > 1e-9) || sides.every((s) => s < -1e-9);
}
// True when no cube is hidden, so the drawing shows the whole shape.
export function showsEveryCube(cubes) {
  const faces = visibleFaces(cubes);
  const seen = new Set(faces
    .filter((face) => !faces.some((f) => f.order > face.order && contains(f.points, centerOf(face.points))))
    .map((face) => face.index));
  return seen.size === cubes.length;
}

// Four straight arms joined at right angles.
function buildShape(random, lengths) {
  const cubes = [[0, 0, 0]];
  let previous = null;
  for (const length of lengths) {
    const direction = random.pick(AXES.filter((a) => !previous || dot(a, previous) === 0));
    for (let i = 0; i < length; i++) cubes.push(add(cubes.at(-1), direction));
    previous = direction;
  }
  // Only neighbors along the chain may touch, so shapes never fold onto themselves.
  const clear = cubes.every((a, i) => cubes.every((b, j) => (
    Math.abs(i - j) <= 1 || a.reduce((sum, n, k) => sum + Math.abs(n - b[k]), 0) > 1
  )));
  return clear ? cubes : null;
}

// Turns a shape to a random angle that hides nothing and isn't already used.
function pose(random, cubes, usedKeys = []) {
  return random.shuffle(ROTATIONS)
    .map((r) => turn(cubes, r))
    .find((turned) => !usedKeys.includes(shapeKey(turned)) && showsEveryCube(turned));
}

export function spatialQuestion(random) {
  for (;;) {
    const lengths = random.shuffle([2, 2, 2, 3]);
    const shape = buildShape(random, lengths);
    // A shape matching its own mirror image would make the mirror a right answer too.
    if (!shape || shapeId(shape) === shapeId(mirror(shape))) continue;
    const reference = pose(random, shape);
    const correct = reference && pose(random, shape, [shapeKey(reference)]);
    if (!correct) continue;

    const ids = new Set([shapeId(shape)]);
    const wrong = [];
    for (let tries = 0; wrong.length < 3 && tries < 200; tries++) {
      const candidate = wrong.length === 0 ? mirror(shape) : buildShape(random, lengths);
      if (!candidate || ids.has(shapeId(candidate))) continue;
      const posed = pose(random, candidate);
      if (!posed) {
        if (wrong.length === 0) break;
        continue;
      }
      ids.add(shapeId(candidate));
      wrong.push(posed);
    }
    if (wrong.length < 3) continue;
    return withOptions(random, {
      category: "spatial", difficulty: 0.8, prompt: "Which shape is the same one, turned around?", reference,
    }, correct, wrong);
  }
}

/* ---------- Logical reasoning: what must be true ---------- */

const TERMS = ["blims", "torks", "vems", "daxes", "lumps", "prells", "wugs", "zivs", "quins", "morts"];
const STATEMENTS = {
  all: { text: (a, b) => `All ${a} are ${b}.`, holds: (both, onlyA) => !onlyA },
  no: { text: (a, b) => `No ${a} are ${b}.`, holds: (both) => !both },
  some: { text: (a, b) => `Some ${a} are ${b}.`, holds: (both) => both },
  someNot: { text: (a, b) => `Some ${a} are not ${b}.`, holds: (both, onlyA) => onlyA },
};

// Every possible world: which combinations of the three groups have members. A region's bits
// say which groups it belongs to. Worlds with an empty group are left out.
const WORLDS = Array.from({ length: 256 }, (_, world) => (
  [0, 1, 2, 3, 4, 5, 6, 7].filter((region) => world >> region & 1)
)).filter((regions) => [1, 2, 4].every((bit) => regions.some((r) => r & bit)));

const isTrue = ({ type, a, b }, regions) => STATEMENTS[type].holds(
  regions.some((r) => r & 1 << a && r & 1 << b),
  regions.some((r) => r & 1 << a && !(r & 1 << b)),
);
// Must the conclusion hold in every world where the premises do?
export function follows(premises, conclusion) {
  return WORLDS.every((w) => !premises.every((p) => isTrue(p, w)) || isTrue(conclusion, w));
}
export const isPossible = (premises) => WORLDS.some((w) => premises.every((p) => isTrue(p, w)));

export function logicQuestion(random) {
  const types = Object.keys(STATEMENTS);
  const names = random.shuffle(TERMS).slice(0, 3);
  const say = (s) => STATEMENTS[s.type].text(names[s.a], names[s.b]);
  const direct = (a, b) => random.pick([{ a, b }, { a: b, b: a }]);
  const conclusions = types.flatMap((type) => [{ type, a: 0, b: 2 }, { type, a: 2, b: 0 }]);
  for (;;) {
    const premises = [
      { type: random.pick(types), ...direct(0, 1) },
      { type: random.pick(types), ...direct(1, 2) },
    ];
    if (!isPossible(premises)) continue;
    const valid = conclusions.filter((c) => follows(premises, c));
    const invalid = conclusions.filter((c) => !follows(premises, c));
    if (valid.length === 0 || invalid.length < 3) continue;
    const correct = random.pick(valid);
    const wrong = random.shuffle(invalid).slice(0, 3);
    return {
      ...withOptions(random, {
        category: "logic", difficulty: 0.5, prompt: "Which conclusion must be true?",
        note: "Every group has at least one member.",
        statements: premises.map(say),
      }, say(correct), wrong.map(say)),
      logic: { premises, correct, wrong },
    };
  }
}

/* ---------- Working memory: positions or order ---------- */

export function memoryQuestion(random) {
  const ordered = random.pick([true, false]);
  const size = ordered ? 4 : 5;
  const count = ordered ? 6 : 8;
  const cells = random.shuffle([...Array(size * size).keys()]).slice(0, count);
  return {
    category: "memory", difficulty: 0.2, ordered, size, cells,
    prompt: ordered ? "Remember the order the squares light up." : "Remember which squares light up.",
  };
}

// The share of squares recalled: in the right position, or in the right order.
export function scoreMemory({ ordered, cells }, recalled) {
  const right = cells.filter((cell, i) => (ordered ? recalled[i] === cell : recalled.includes(cell))).length;
  return { right, total: cells.length };
}

export const CATEGORIES = [
  { id: "pattern", name: "Pattern recognition", generate: patternQuestion },
  { id: "number", name: "Numerical reasoning", generate: numberQuestion },
  { id: "spatial", name: "Spatial reasoning", generate: spatialQuestion },
  { id: "logic", name: "Logical reasoning", generate: logicQuestion },
  { id: "memory", name: "Working memory", generate: memoryQuestion },
];
