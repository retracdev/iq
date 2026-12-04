// Turns answers into an IQ-style estimate (average 100, standard deviation 15).
//
// This is a three-parameter item response model with a normal prior: start by assuming an
// average player, then shift toward the ability that best explains the answers. Harder
// questions count for more, and lucky guesses are allowed for. The difficulties are
// hand-picked rather than measured from real players, so scores are for fun.

const DISCRIMINATION = 2;

// Each response is { difficulty, guess, credit }, where credit runs from 0 to 1.
export function estimateIq(responses) {
  let weight = 0, sum = 0, squares = 0;
  for (let ability = -4; ability <= 4; ability += 0.02) {
    let likelihood = Math.exp(-ability * ability / 2);
    for (const { difficulty, guess, credit } of responses) {
      const p = guess + (1 - guess) / (1 + Math.exp(-DISCRIMINATION * (ability - difficulty)));
      likelihood *= p ** credit * (1 - p) ** (1 - credit);
    }
    weight += likelihood;
    sum += likelihood * ability;
    squares += likelihood * ability * ability;
  }
  const mean = sum / weight;
  const deviation = Math.sqrt(squares / weight - mean * mean);
  const toIq = (ability) => Math.round(100 + 15 * ability);
  return { iq: toIq(mean), low: toIq(mean - deviation), high: toIq(mean + deviation) };
}
