# Geminid directions and speeds

The [stream model](../src/simulation/arrivals/kinematics.ts) gives a **geocentric** speed and an Earth-centered inertial (ECI) unit vector pointing toward the source. The particle travels in the opposite direction. Atmospheric entry speed and speed relative to rotating air are separate quantities.

## Mean stream

The default parameters follow [Moorhead, Clements & Vida, equations 5–7 and Table 1](https://arxiv.org/pdf/2205.15423#page=8). Let Δ be the signed difference in degrees between J2000 solar longitude and 262.2°, wrapped to [−180°, 180°).

| Parameter                             | Mean                  |
| ------------------------------------- | --------------------- |
| Radiant longitude relative to the Sun | 207.995° − 0.092 Δ    |
| Ecliptic latitude                     | 10.466° − 0.103 Δ     |
| Geocentric speed                      | 33.881 + 0.088 Δ km/s |

Add the Sun's longitude back before rotating the ecliptic vector through the [J2000 obliquity](https://github.com/liberfa/erfa/blob/master/src/obl06.c). At Δ = 0 the resulting direction has RA 113.669° and declination +32.261°. This lies about 1.59° from the 2A [IMO calendar guide](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=20). The physical model uses the GMN center and spread together. The 262.2° reference specifies the origin of the drift fit. The flux profile sets the timing of maximum activity independently.

## Particle variation

The [GMN nominal fit](https://arxiv.org/pdf/2205.15423#page=9) spans three days and 1,279 Geminids. Applying it to the rest of the season is an extrapolation.

- **Direction.** Draw the angular separation from a 65% / 35% mixture of Rayleigh distributions with scales 0.26° and 0.53°. The result has median separation near 0.38°. The paper's 0.34° estimate for just the most active night is a different statistic. Choose a uniform bearing and rotate on the unit sphere. Each component is conditioned on separation ≤3° so spatial queries have a finite bound. This discards less than one part per million of the mixture.
- **Speed.** The ±0.022 km/s reported for the mean speed describes uncertainty in the fitted intercept. For event variation, use 0.47 km/s as an approximate scale from the WMPL reduction of 584 FRIPON Geminid fireballs in [Shober et al., Table 2](https://arxiv.org/pdf/2510.21690#page=7). Observational scatter includes measurement effects, and this brighter sample may differ from the much smaller particles at the flux threshold. Use one component of an isotropic Gaussian conditioned on radius ≤4 standard deviations. This keeps speed within ±1.88 km/s of the drifting mean.

The sampler treats direction and speed residuals as independent and ignores potential mass dependence. Each uses a separate deterministic stream. The [tests](../src/simulation/arrivals/kinematics.test.ts) check reference angles, wraparound, pole behavior and the resulting distributions over 50,000 samples.
