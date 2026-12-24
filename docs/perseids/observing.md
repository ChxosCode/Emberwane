# Watch and inspect the Perseids

Open **Explore → Watch Perseids**. Leave the camera pointed high in the south. A bright streak crosses Pegasus about seven seconds into this simulated August night. Choose **Watch again** to restore the southward framing and play at 1× from three seconds before the streak. **Inspect** pauses this Perseid at its Empirical emission peak. Both actions remain in **Perseids** after the short prompt disappears. **Rewind 10 seconds** or **J** keeps your direction. **H** hides or restores the controls.

**Explore → Inspect a Perseid** opens the same meteor paused at the Empirical maximum. Choose **Compare** to see the models together. Selecting a model keeps the current instant. Its **Emission peak** button moves the clock to the maximum emitted optical power for that model, regardless of graph selection.

## The Pegasus event

| Setting                     | Guided observation                                              |
| --------------------------- | --------------------------------------------------------------- |
| Site                        | Chicago, 41.8781° N, 87.6298° W, elevation 180 m                |
| Start                       | August 13, 2026 at 08:18:15 UTC                                 |
| View                        | 180° azimuth, 60° altitude, 72° vertical field of view          |
| Landscape and display       | Open Prairie, Natural brightness, Classic color, Refined optics |
| Physics                     | Empirical, intact, 0.022 mg minimum, seed 837294                |
| Reference observer          | Facing south, dark rural conditions, observer seed 1            |
| Crossing                    | 08:18:21.488 UTC at 120 km                                      |
| ID                          | `PER.1.v1.837294.stream.2ydbn2.-38.-4.1`                        |
| Mass and air-relative speed | 112.197 mg and 58.913 km/s                                      |

The [example definition](../../src/observer/examples.ts) selects an existing crossing by ID and time. It never inserts a meteor or edits its brightness. Watching continues at 1× after the event. Replaying requires the same simulation settings. This particular meteor is a seeded realization of an annual shower, with no claim that it was observed in the real sky.

| Model     | Emission peak UTC | Peak height | Absolute magnitude at 100 km |
| --------- | ----------------- | ----------: | ---------------------------: |
| Empirical | 08:18:22.000      |    95.78 km |                        −1.43 |
| Classical | 08:18:22.357      |    79.07 km |                        −1.40 |
| Thermal   | 08:18:22.207      |    86.01 km |                        −1.81 |

Try **Classical → Emission peak**. The clock reads 08:18:22.357 UTC. In **Overview → Observation**, **Received peak** goes to 08:18:22.364 and **Best contrast** goes to 08:18:22.363. The brightest emission, maximum light reaching the site and best chance of detection can occur at different instants.

The [clear-sky update](../clear-sky.md) retains the guide’s three peak times, the reference observer’s gaze and the same seed. In particular, the Thermal crossing is still missed in that field despite being bright along its own path.

At the Empirical peak the received magnitude is about −1.24. The pulse lasts 452 ms and covers about 10.68° of sky. The position of maximum light is about 48° from the mean radiant. This separation lets the observer see a long moving streak. Centering the radiant instead is useful for studying convergence.

The familiar **Watch Geminids** particle weighs 110.734 mg. At its own Empirical peak it moves across the sky at 13.42°/s, compared with this Perseid's 25.74°/s. Their similar masses make a useful starting point for exploration. Geometry, range and individual light curves also differ. The **Inspect a Geminid** guide opens on Thermal, so choose the Empirical peak to compare the same model.

To compare detection estimates, select **Thermal** and jump to its emission peak. Under **Overview → Observation**, the guided south-facing observer has a 100% field chance and reports the meteor. In **Observing conditions**, change **Field azimuth** to 0° (north). With observer seed 1 the fixed-field chance falls to 1.81% and the result becomes **Missed**, while **Watching best path** stays at 100%. The simulated observer samples only the portion of the path inside the fixed field. The camera can look anywhere without changing either probability.

## Choose your own sky

Open **Observation settings** with the telescope, **M** or **Explore → Custom observation**. Choose **Perseids** in the **Meteor shower** selector. The draft preserves the selected UTC date and time, site, landscape, atmospheric settings, display options, layer switches and seed. Switching from December will initially show **Out of season**.

- **Use peak date** changes only the UTC date in the selected year. The modeled peak falls on August 12 in 2025 and August 13 in 2026. The printed season and peak ranges describe typical annual dates. The exact shortcut follows the maximum of the [fitted physical activity](README.md), independently of the time of day, mass cut, weather and local visibility.
- **Use Chicago preset** sets the observing site to Chicago, including elevation, with an 08:00 UTC start on August 13, 2026. It keeps the selected landscape, conditions and simulation choices. This is the [benchmark minute](numerical-sky.md#inspect-the-same-particle). For the guided Pegasus minute enter **08:18:15**, use the original seed with Empirical and open **Local entries → Brightest geometric peak**.
- **About this shower** gives the parent body, IAU code, typical speed, nominal ZHR and supported model confidence. The activity percentage is the unfiltered physical rate relative to model peak. Both activity and ZHR differ from the number of meteors that reach one observer.
- **Empirical** uses the [fitted heights and light curve](flights.md). **Classical** and **Thermal** are [experimental numerical comparisons](numerics.md) with a 2,000 kg/m³ reference. The [365 kg/m³ study](materials.md) is an offline comparison. Spectral mode starts with a neutral reference. To compare experimental line colors during Flight, choose material composition in Spectrum and raise **Line limit** above zero.
- Within one settings visit each shower remembers its mass threshold, model, material and breakup selections. On first switching to another shower its defaults apply. The Geminid minimum is 0.2 mg and the Perseid minimum is 0.022 mg.

Check **Show Perseid flights** under **Meteor activity**. If you started from **Explore the night sky**, both meteor layers may still be off. **Enable flights** restores streaks while preserving your other choices. Entry markers alone show crossings at 120 km.

The preview updates without starting a flight calculation. Open **Details** on short screens to check the radiant, relative activity, solar and lunar elevations and potential visibility limitations. At the guided opening the activity is 95.9% of maximum, the radiant is 54.6° high, the Sun is at −24.6° and the Moon is at −31.3°. An elevated radiant under a dark sky can be a better observing opportunity than the instant of maximum incoming flux. The preview allows daylight, out-of-season and below-horizon observations.

**Restart observation** starts at the specified UTC with the prior play or pause preference, 1× speed and the chosen zoom. It centers the radiant when at or above the horizon. When the radiant is missing or below the horizon the previous direction remains. During a guided visit, the draft starts from the visible example. **Start custom observation** ends the visit and replaces the previous observation. **Start observation** opens the configured sky from the direct demo. Cancel a saved-work warning to return to the draft.

Choose **All sky** when ready to calculate a visibility report. Above 1× in the numerical models the app navigates time and suspends numerical trajectories. Pause or slow down to see them.

## Find the radiant

Press **N** and search for `PER`, `Mirfak` or `Miram`. **Sky guides → Show shower guide → Frame shower guide** frames Perseus, those two stars and the calculated radiant. The radiant can lie across a constellation boundary. At the guided opening the mean is in Camelopardalis, while the meteor itself peaks in Pegasus. In **Flight → Overview**, choose **Show radiant relationship** to follow the trajectory back toward its source.

With either simulation layer active, the guide uses the physical stream mean. Turning off both flights and entry markers switches to the [IMO calendar reference](../sky-navigation.md#guides). Neither guide moves particles.

## Returning to your observation

**View example sky** keeps you in the guided visit. Find **Leave example** in **Explore**, **Other exits** or, on a phone, **More**. Opening settings holds the sky at the last presented instant. Canceling or pressing Escape resumes it with the previous playback state. From a guided sky the settings start from that example's configured UTC, site and current options. Cancel keeps the visit open. **Leave example** restores the observation and saved experiment from before the first example, even after switching between examples.

Applying a custom sky ends the visit and replaces the previous observation. Emberwane asks for confirmation if that would discard saved experimental work in either sky. Canceling confirmation keeps the draft. A failed landscape change can be retried or canceled before any settings are committed.
