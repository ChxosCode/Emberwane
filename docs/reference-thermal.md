# Independent thermal entry checkpoints

Run `python3 docs/reference-thermal.py` from the project root with Python 3.8 or later. The [script](reference-thermal.py) needs only the standard library and runs offline. It checks the numerical solution of a specified evaporation model. It does not measure a Geminid's material properties.

## Reference case

A 1 mg sphere of bulk density 2,000 kg/m³ enters vertically at the equator at 35,600 m/s and 120 km. Assume fixed direction, no gravity during flight and the [exponential atmosphere](atmosphere.md) with density 5.6 × 10⁻⁷ kg/m³ at 100 km and scale height H = 6,000 m. The projected and evaporating area is S = πr² and the radiating area is 4S. Stop at a remaining mass of 10⁻¹² kg.

The equations follow [Vida, Brown and Campbell-Brown (2018), section 2.1](https://arxiv.org/pdf/1807.03213#page=2). We use their initial and background temperatures of 280 K, specific heat 1,000 J/(kg·K), emissivity 0.9, heat transfer coefficient 0.5, drag coefficient Γ = 1 and evaporation coefficient 0.5. The evaporating species has particle mass 36 u and saturation pressure 101,325 Pa at 1,850 K. Ambient vapor pressure is zero. The fixture sets the removal energy to 6 MJ/kg as an illustrative value and adopts the [paper's 0.7% faint-meteor efficiency](https://arxiv.org/pdf/1807.03213#page=3). Atmospheric profile, starting altitude, gravity treatment and mass cutoff differ from the paper.

## Independent variable and numerical method

Use the speed lost since entry, q = v₀ − v, in m/s. Drag makes q strictly increasing for this case. The script integrates time, atmospheric density, log mass ratio, temperature, received heat and net radiative cooling. The exponential atmosphere gives altitude directly from density. The code uses no Earth-coordinate transforms, TypeScript rate functions or time-domain RK4 steps.

Let p = Γρv² be drag force per projected area, j the positive evaporative mass flux and δ the bulk density. For a sphere m/S = 4δr/3. The change of independent variable gives

```text
dt/dq           = 4δr/(3p)
dρ/dq           = ρv (dt/dq)/H
d ln(m/m₀)/dq   = −j/p
dT/dq           = (heating flux − radiative flux − Qj)/(cₚ p)
```

Both heat fluxes use projected area as denominator. Multiplying a flux by m/p gives the derivative of its integrated energy with respect to q. Optical energy follows directly from the loss of kinetic energy times the constant luminous efficiency. This provides an independent check on integrated optical power.

Each step uses the [modified midpoint method with polynomial extrapolation](https://arxiv.org/pdf/1703.02479#page=5) over 2, 4, 6 and 8 subdivisions. The script brackets turning points using derivatives of temperature, log optical power and log mass-loss rate. Bisection locates those zeros, the mass cutoff, both half-maximum crossings and the 5% and 95% energy crossings. These brackets assume the single-peaked curves of this fixture. The method requires nonzero drag and a positive air density throughout the interval.

Runs at 1 and 0.5 m/s of speed lost per step must agree within 10⁻⁹ relative on each reported quantity. Row names that are numbers indicate the remaining speed in m/s. A few results rounded for readability follow.

| Event               | Elapsed time (s) | Height (km) | Temperature (K) | Optical power (W) |
| ------------------- | ---------------: | ----------: | --------------: | ----------------: |
| Maximum light       |         0.918316 |      87.435 |         1,676.6 |           13.9079 |
| Fastest mass loss   |         0.924711 |      87.213 |         1,680.6 |           13.8930 |
| Highest temperature |         1.101058 |      81.269 |         1,766.4 |            1.3515 |
| Mass cutoff         |         1.145111 |      79.980 |         1,693.1 |            0.0015 |

The width at half maximum is 0.335780 s. The central 90% of the 4.435758 J optical energy spans 0.676501–1.047257 s. The cutoff leaves nonzero optical power. Width and energy intervals refer to the solution through that cutoff.
