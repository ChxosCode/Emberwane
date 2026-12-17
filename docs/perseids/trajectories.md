# Perseid trajectory reference · August 2022

Of **14,357** August 2022 records assigned to PER, **12,910** passed the trajectory quality cuts. This reproduces the exploratory count. Of those accepted, 245 (1.90%) began at or above 120 km and none peaked that high. In the group brighter than −2, 221 of 3,247 (6.81%) began at or above the boundary. The 120 km simulation boundary can omit early light from that group.

The [measurement summary](trajectories.json) includes counts, medians and the inclusive 10th and 90th percentiles of the full accepted sample. The table gives medians within each bin, with brightness normalized to 100 km and heights above the WGS 84 ellipsoid.

| Peak absolute magnitude |  Count | Begin km | Peak km | End km | Duration ms | Entry angle | Initial km/s | Geocentric km/s | Begin ≥120 km |
| ----------------------- | -----: | -------: | ------: | -----: | ----------: | ----------: | -----------: | --------------: | ------------: |
| Brighter than −2        |  3,247 |   110.85 |   94.07 |  89.19 |         530 |      50.82° |        60.35 |           59.19 |           221 |
| −2 to below 0           |  7,767 |   109.16 |  100.21 |  95.25 |         340 |      47.98° |        59.89 |           58.71 |            23 |
| 0 to below +2           |  1,876 |   109.03 |  103.44 |  98.60 |         265 |      43.64° |        59.45 |           58.25 |             1 |
| +2 to below +4          |     20 |   110.69 |  106.75 | 101.79 |         285 |      33.16° |        58.52 |           57.29 |             0 |
| +4 and fainter          |      0 |        — |       — |      — |           — |           — |            — |               — |             — |
| All                     | 12,910 |   109.43 |   99.66 |  94.66 |         360 |      47.96° |        60.00 |           58.82 |           245 |

## Selection and limitations

[Global Meteor Network](https://globalmeteornetwork.org/data/) supplied the [monthly trajectory file](https://globalmeteornetwork.org/data/traj_summary_data/monthly/traj_summary_monthly_202208.txt) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Emberwane filtered and summarized it using the [GMN column definitions](https://globalmeteornetwork.org/data/media/GMN_orbit_data_columns.pdf). See [Vida et al. (2021)](https://doi.org/10.1093/mnras/stab2008) for the network methodology.

The [reference tool](../reference-flights.py) selects the exact IAU code and UTC year. Both endpoints must be in camera coverage (79 rejections). The convergence angle must be at least 15° (1,336 rejections). Initial and geocentric speeds, mass and duration must be positive, elevation must be in (0°, 90°], and heights must decrease strictly from beginning through peak to a positive end (32 rejections). Each rejected candidate counts once. The height fraction measures the fraction of total height lost before peak.

The initial velocity is the apparent ground-fixed measurement `Vinit`. The independent geocentric column is `Vgeo`. The exploratory calculation used the average ground-fixed column `Vavg` for the second speed. Reading the correct column changes that median from 58.883 to **58.815 km/s**. The preliminary counts, heights and durations are unchanged.

These statistics describe observed, triangulated optical trajectories. Camera sensitivity, geometry and endpoint coverage affect selection. Only 20 accepted records reached +2 or fainter. This sample alone cannot establish the abundance or light curves of the faint population. The annual flux profile uses separate GMN flux tables.

## Reproduce

The raw table stays outside the project. To verify both its SHA-256 and the complete summary from a local copy, run the following from the project root. Keep the archive filename intact.

```sh
python3 docs/reference-flights.py --shower PER --years 2022 \
  --verify docs/perseids/trajectories.json /path/to/traj_summary_monthly_202208.txt
```

For a deliberate regeneration, replace `--verify` with `--json` and format the resulting JSON with project Prettier. Use a separate output path when evaluating an updated source. An explicit HTTPS URL also works in place of the local path. Without an output flag, `--shower` or `--years` prints JSON. For multiple seasons pass comma-separated years. The [original Geminid command](../flight-model.md) retains its grouped text output.

Run `python3 -B -m unittest discover -s tools/perseids -p test_trajectories.py` for the offline fixture tests. They require no downloaded trajectory file.
