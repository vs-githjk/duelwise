// exp(x) from + - * / floor round only, so the agent's softmax gives the same bits in Bun and in every phone
// browser (Math.exp is not specified to round the same way across engines). Range reduction x = k ln2 + r with
// |r| <= ln2 / 2, a degree 13 Taylor series for e^r (error under 1e-16), then the exact scaling by 2^k.
const LN2 = 0.6931471805599453
const INV_LN2 = 1.4426950408889634

export function detExp(x: number): number {
  if (x < -745) return 0
  const k = Math.round(x * INV_LN2)
  const r = x - k * LN2
  let term = 1
  let sum = 1
  for (let n = 1; n <= 13; n++) {
    term = (term * r) / n
    sum += term
  }
  // Multiplying or dividing by 2 is exact, so the scaling adds no rounding.
  let out = sum
  for (let i = 0; i < k; i++) out *= 2
  for (let i = 0; i > k; i--) out /= 2
  return out
}

// tanh(x) from + - * / floor round only, for the same reason: the engine's tanh is not specified to round the same way,
// and the Glasscut policy runs on the page and on the server and must give the same bits in both. tanh(x) = e / (e + 2)
// with e = exp(2|x|) - 1 (from the same series as detExp, kept apart from its leading 1) for |x| of 1 or more, and a
// continued fraction below 1. Past 20 the answer rounds to exactly 1 in float64, so it is returned as 1.
const TANH_CLAMP = 20

export function detTanh(x: number): number {
  if (x !== x) return x
  const a = x < 0 ? -x : x
  if (a >= TANH_CLAMP) return x < 0 ? -1 : 1
  if (a === 0) return x
  if (a < 1) {
    // Lambert's continued fraction, tanh a = a / (1 + a^2 / (3 + a^2 / (5 + ...))), worked from the inside out: every term
    // is positive, so each division adds well under an ulp, where e / (e + 2) would add several for a small a.
    const a2 = a * a
    let cf = 27
    for (let d = 25; d >= 1; d -= 2) cf = d + a2 / cf
    const t = a / cf
    return x < 0 ? -t : t
  }
  const y = 2 * a
  const k = Math.round(y * INV_LN2)
  const r = y - k * LN2
  let term = 1
  let s = 0
  for (let n = 1; n <= 13; n++) {
    term = (term * r) / n
    s += term
  }
  let e = s
  if (k !== 0) {
    // e^y - 1 = (2^k - 1) + 2^k s: both parts are positive (y >= 0 gives k >= 1 here), so nothing cancels.
    let pow = 1
    for (let i = 0; i < k; i++) pow *= 2
    e = pow - 1 + s * pow
  }
  const t = e / (e + 2)
  return x < 0 ? -t : t
}
