// Draws questions as HTML strings. All values come from generators.js, never from user input.

const COUNT_WORDS = ["", "one", "two", "three"];

export function describeTile({ shape, count, fill }) {
  return `${COUNT_WORDS[count]} ${fill} ${shape}${count > 1 ? "s" : ""}`;
}

let patternId = 0;
export function tileSvg(tile) {
  const { shape, count, fill } = tile;
  // Ids must be unique on the page for each tile to find its own stripes.
  const id = `stripes-${patternId++}`;
  const paint = { solid: "currentColor", striped: `url(#${id})`, outline: "none" }[fill];
  const shapes = Array.from({ length: count }, (_, i) => {
    const x = 60 + (i - (count - 1) / 2) * 34;
    return {
      circle: `<circle cx="${x}" cy="60" r="12"/>`,
      square: `<rect x="${x - 12}" y="48" width="24" height="24" rx="2"/>`,
      triangle: `<path d="M${x} 47l13 25h-26z"/>`,
      diamond: `<path d="M${x} 45l13 15-13 15-13-15z"/>`,
    }[shape];
  }).join("");
  return `<svg class="figure" viewBox="0 0 120 120" aria-hidden="true"><defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v5" stroke="currentColor" stroke-width="4"/></pattern></defs><g fill="${paint}" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round">${shapes}</g></svg>`;
}

export function cubesSvg(faces) {
  const all = faces.flatMap((face) => face.points);
  const [xs, ys] = [0, 1].map((i) => all.map((p) => p[i]));
  // One scale for every shape, so size never hints at the answer.
  const view = 9;
  const x = (Math.min(...xs) + Math.max(...xs) - view) / 2;
  const y = (Math.min(...ys) + Math.max(...ys) - view) / 2;
  const polygons = faces.map((face) => (
    `<polygon class="face-${face.axis}" points="${face.points.map((p) => p.map((n) => n.toFixed(3)).join()).join(" ")}"/>`
  )).join("");
  return `<svg class="figure cubes" viewBox="${x} ${y} ${view} ${view}" aria-hidden="true">${polygons}</svg>`;
}
