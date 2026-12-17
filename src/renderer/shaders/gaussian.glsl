// Normal tail probability at |x|, Abramowitz & Stegun 7.1.26.
float tail(float x) {
  float t = 1.0 / (1.0 + 0.231641888 * abs(x));
  return 0.5 * t * (0.254829592 + t * (-0.284496736 + t * (1.421413741
    + t * (-1.453152027 + t * 1.061405429)))) * exp(-0.5 * x * x);
}

// Average unit-integral Gaussian over a uniform line. The longitudinal
// and transverse axes may have different widths in a projected atmosphere.
float sweptGaussian(vec2 offset, float lenPx, vec2 widths) {
  float len = lenPx / widths.x;
  vec2 p = abs(offset) / widths;
  if (len < 0.35) {
    // Match the second moment instead of subtracting two near-equal CDFs.
    float variance = 1.0 + len*len/12.0;
    return 0.159154943 * exp(-0.5 * (p.x*p.x/variance + p.y*p.y))
           * inversesqrt(variance) / (widths.x * widths.y);
  }
  vec2 bounds = p.x + vec2(-0.5, 0.5) * len;
  float first = tail(bounds.x);
  float area = (bounds.x < 0.0 ? 1.0-first : first) - tail(bounds.y);
  return 0.3989422804 * exp(-0.5*p.y*p.y) * max(0.0, area) / (widths.x * widths.y * len);
}
