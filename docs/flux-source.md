# Geminid flux calibration

The [packaged profile](../src/simulation/arrivals/flux.ts) describes a representative shower. Its flux is the expected number of incoming particles per square kilometer perpendicular to the stream per hour, at a reference mass of 0.2 mg and above. It is independent of location, viewing direction, clouds and perceived brightness. The application needs no network connection to calculate it.

## What the observations constrain

[Vida et al. (2022), Figure 12 and conclusions](https://arxiv.org/pdf/2206.11365#page=14) report a combined peak of 0.02004 km⁻² h⁻¹ at J2000 solar longitude 261.98° for 2020 and 2021. The quoted uncertainty is about 0.0005 km⁻² h⁻¹ in flux and 0.08° in longitude. This calibration assumes a differential mass index of 1.7 and a population index of 1.9. The study's equivalent visual rate of 128.2 per hour and the [IMO calendar's nominal ZHR of 150](https://www.imo.net/files/meteor-shower/cal2026.pdf#page=20) are separate observational references. Neither is a second arrival rate.

## How to reproduce the curve

The shape uses the [2020 GEM archive](https://globalmeteornetwork.org/flux/csv/flux_GEM_sol%3D256.00-266.00_year_2020.csv) and [2021 GEM archive](https://globalmeteornetwork.org/flux/csv/flux_GEM_sol%3D256.00-266.00_year_2021.csv) from the Global Meteor Network (GMN). These annual products have different binning from the paper's combined measurements. Their +6.5 magnitude mass equivalents are 0.167 and 0.169 mg. We use their relative shapes and anchor the physical scale to the paper.

1. From each CSV take columns 3 and 4, the solar longitude weighted by time–area product and the +6.5 flux per **1000 km²** per hour. Ignore comments, empty rows and bins centered outside the GMN operational range of 256° to 266°.
2. Linearly interpolate each year's samples at 0.25° intervals from 256.25° through 265.25°, using 261.98° in place of 262°. Both years cover this grid.
3. Give the two interpolated values equal weight at each node. The mean at 261.98° is 19.0999808874 in the CSV units. Divide every mean by that peak and multiply by 0.02004. Round the result to eight decimal places for reproducibility.
4. Add zero-valued nodes at 251.46° and 268.74°, matching the [2A seasonal guide](../src/astronomy/radiant.ts). Use linear interpolation between all nodes and zero outside them.

Both outer tapers are assumptions. The sampling interval is roughly six hours near the peak. This model cannot resolve brief outbursts, establish a recurring double peak or reconstruct a particular year. Updating the source table or the interpolation requires a new generator or dataset version for stable replay.

## Data credit

Emberwane resampled, averaged, normalized and tapered the Global Meteor Network's [flux data](https://globalmeteornetwork.org/flux/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). GMN acknowledges support from NASA's Meteoroid Environment Office and the Western Meteor Physics Group under agreement 80NSSC21M0073. See [Vida et al. (2021), network methodology](https://arxiv.org/abs/2107.12335) and [Vida et al. (2022), optical flux methodology](https://doi.org/10.1093/mnras/stac1766).
