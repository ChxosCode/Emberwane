// Independent scalar reference for the Phase B viewer. No app or GPU code.
// Backwards path tracing in concentric shells, with next-event estimation
// for a unit directional light, analog absorption and Lambertian ground.
// Build and reproduce with the command in docs/clear-sky.md.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <vector>

constexpr double pi = 3.141592653589793;
constexpr double radius = 6371, asymmetry = 0.7, ground = 0.1;
constexpr int hitGround = -1, escaped = -2;

struct Vector {
  double x, y, z;

  Vector operator+(Vector a) const { return {x + a.x, y + a.y, z + a.z}; }
  Vector operator*(double v) const { return {x * v, y * v, z * v}; }
  double dot(Vector a) const { return a.x * x + a.y * y + a.z * z; }
  Vector cross(Vector a) const {
    return {y * a.z - z * a.y, z * a.x - x * a.z, x * a.y - y * a.x};
  }
  Vector unit() const { return *this * (1 / std::sqrt(dot(*this))); }
};

struct Shell {
  double inner, outer; // squared radii in km²
  double extinction, molecular, aerosol; // loss and scattering per km
};

std::vector<Shell> shells;
std::mt19937_64 rng(149753);
double random01() { return ((rng() >> 12) + 0.5) * 0x1p-52; }
double square(double x) { return x * x; }

void profile(int band) {
  // Explicit integrated optical depths, matched to the nominal 0.20 case.
  const double M[] = {0.42, 1, 2.44}, A[] = {0.94, 1, 1.085}, O[] = {0.35, 1, 0.045};
  const double tau = 0.2 * std::log(10.) / 2.5;
  shells.clear();
  for (double h = 0; h < 100;) {
    const double dh = h < 4 ? 0.125 : (h < 12 ? 0.5 : 1.);
    const double m = (tau * 0.543 - 0.015) * M[band] *
                     (std::exp(-h / 8) - std::exp(-(h + dh) / 8)) / dh;
    const double a = tau * 0.457 * A[band] *
                     (std::exp(-h / 1.2) - std::exp(-(h + dh) / 1.2)) / dh;
    const double o = 0.015 * O[band] * std::max(0., 1. - std::abs(h + dh * 0.5 - 25) / 15) / 15;
    shells.push_back({square(radius + h), square(radius + h + dh), m + a + o, m, 0.9 * a});
    h += dh;
  }
}

// Follow a ray to the sampled optical depth. After closest approach the
// next intersection is always with the outside of the current shell.
int trace(Vector p, Vector d, int i, double limit, double &distance, double &tau) {
  const double projection = d.dot(p), impact = p.dot(p) - projection * projection;
  distance = tau = 0;
  bool inward = projection < 0;
  while (i >= 0 && i < int(shells.size())) {
    const auto &b = shells[i];
    if (impact >= b.inner) inward = false;
    const double boundary = inward ? -std::sqrt(b.inner - impact)
                                   : std::sqrt(std::max(0., b.outer - impact));
    const double end = boundary - projection;
    const double step = std::max(0., end - distance) * b.extinction;
    if (tau + step > limit) {
      distance += (limit - tau) / b.extinction;
      return i;
    }
    tau += step;
    distance = end;
    i += inward ? -1 : 1;
  }
  return i < 0 ? hitGround : escaped;
}

// The separate direct ray uses an effectively infinite optical free path.
double disk(Vector p, Vector sun, int i) {
  double distance, tau;
  return trace(p, sun, i, 1e20, distance, tau) == hitGround ? 0. : std::exp(-tau);
}

Vector scatter(Vector d, double cosine) {
  const Vector u = d.cross(std::abs(d.x) < 0.9 ? Vector{1, 0, 0} : Vector{0, 1, 0}).unit();
  const Vector v = d.cross(u);
  const double phi = 2 * pi * random01();
  return d * cosine + (u * std::cos(phi) + v * std::sin(phi)) *
                      std::sqrt(std::max(0., 1 - cosine * cosine));
}

double path(Vector d, Vector sun) {
  Vector p{0, 0, radius};
  double answer = 0;
  int i = 0;
  for (int j = 0; j < 48; j++) {
    double distance, tau;
    i = trace(p, d, i, -std::log(random01()), distance, tau);
    if (i == escaped) break;
    p = p + d * distance;
    if (i == hitGround) {
      const Vector n = p.unit();
      answer += ground * std::max(0., n.dot(sun)) * disk(p, sun, 0) / pi;
      if (random01() >= ground) break;
      d = scatter(n, std::sqrt(random01()));
      i = 0;
      continue;
    }

    const auto &b = shells[i];
    const double g = asymmetry, c = d.dot(sun);
    const double rayleigh = 0.75 * (1 + c * c);
    const double mie = (1 - g * g) / std::pow(1 + g * g - 2 * g * c, 1.5);
    answer += disk(p, sun, i) * (b.molecular * rayleigh + b.aerosol * mie) /
              (4 * pi * b.extinction);

    // Sample a new direction from the selected phase function. Absorption
    // terminates this path, so surviving paths need no extra albedo factor.
    const double r = random01() * b.extinction;
    double mu;
    if (r < b.molecular) {
      do {
        mu = 2 * random01() - 1;
      } while (random01() > 0.5 * (1 + mu * mu));
    } else if (r < b.molecular + b.aerosol) {
      mu = (1 + g * g - square((1 - g * g) / (1 - g + 2 * g * random01()))) / (2 * g);
    } else {
      break;
    }
    d = scatter(d, mu);
  }
  return answer;
}

int main() {
  constexpr int n = 250000;
  struct Case { int sun, eye, az; };
  const Case cases[] = {
    {65, 90, 0}, {65, 25, 180}, {15, 15, 35}, {3, 12, 0},
    {0, 30, 180}, {-2, 20, 0}, {-6, 90, 0}, {-6, 10, 180}
  };
  std::puts("sun,altitude,azimuth,band,radiance,stderr");
  for (auto test : cases) {
    const double a = test.sun * pi / 180, e = test.eye * pi / 180, b = test.az * pi / 180;
    const Vector d{std::cos(b) * std::cos(e), std::sin(b) * std::cos(e), std::sin(e)};
    const Vector sun{std::cos(a), 0, std::sin(a)};
    for (int band = 0; band < 3; band++) {
      profile(band);
      double sum = 0, sum2 = 0;
      for (int j = 0; j < n; j++) {
        const double light = path(d, sun);
        sum += light;
        sum2 += light * light;
      }
      const double stderrMean = std::sqrt((sum2 - sum * sum / n) / (double(n) * (n - 1)));
      std::printf("%d,%d,%d,%c,%.10g,%.7g\n", test.sun, test.eye, test.az,
                  "RGB"[band], sum / n, stderrMean);
      std::fflush(stdout);
    }
  }
}
