# Multi-ring habitat — physics and design notes

## Proposed layout

Treat the current Three Gravity Rings assembly as one disk. Its three floors, machinery, cargo deck and radial railway share a rotation rate. Place successive disks at different positions on the same axis. Connect them by a non-spinning service spine with an independent rotary interface at each disk. This is a concept for the next lesson. No mass budget or structural qualification is implied.

[The existing lesson](../../scenes/rotating-habitat.json) uses a single angular rate. A rigid rail can connect all the floors in one disk. It cannot bridge two rotors at different speeds. If separate speeds are desired **within** a disk, each ring needs its own support path and transfer system with clearance from the other rings, spokes and rail cars. Axial separation makes it easier to reuse the existing design.

## What changes when RPM changes?

Use signed RPM n, angular speed ω = 2πn/60, tangential velocity v = ωr and apparent gravity for a stationary occupant a = ω²r. Use 9.81 m/s² per g as in the lesson. At zero RPM the period is undefined. At 1,000 m outer radius the following are alternative settings for any one disk.

| Setting | RPM magnitude | Period (s) | Rim speed (m/s) | Outer g | Middle g | Inner g |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Existing default | 0.9000 | 66.67 | 94.25 | 0.905 | 0.302 | 0.151 |
| Earth target | 0.9458 | 63.44 | 99.05 | 1 | 1/3 | 1/6 |
| Lower gravity | 0.5461 | 109.88 | 57.18 | 1/3 | 1/9 | 1/18 |
| Lower gravity | 0.3861 | 155.39 | 40.44 | 1/6 | 1/18 | 1/36 |

An identical disk can reverse direction and preserve all three gravity magnitudes. A change in RPM magnitude changes every level. To preserve outer gravity at a different speed, use R₂ = R₁(n₁/n₂)². Halving speed requires four times the radius. Label levels by measured g when independent controls are active. For someone walking at signed tangential speed u relative to a steady floor, the required inward acceleration is (ωr + u)²/r for r > 0. Reversing the disk reverses which walking direction feels heavier.

## Stability and operations

- **Angular momentum.** For a common fixed axis H = Σ Iᵢωᵢ, with Iᵢ = ∫r² dm for each assembly. Include machinery and cargo. Two identical disks at opposite speeds cancel axial momentum. Three identical disks at equal nonzero speed magnitudes cannot cancel it by direction alone. At +n, −n, +n the residual equals one disk. A middle disk at −2n would cancel it but quadruple its gravity and ideal centrifugal load. Four identical disks in opposed pairs preserve all gravity targets and allow cancellation. Equal-and-opposite rotation still stores energy E = Σ Iᵢωᵢ²/2.
- **Reaction torque.** Changing one speed or moving freight radially changes Iω. Motors exchange angular momentum with the spine or another rotor. A stationary spine requires balanced torque or an external momentum-management system. Paired loads cancel first-order imbalance but both add inertia as they move outward. Do not animate a sudden reversal as a physically free maneuver.
- **Attitude and flexibility.** Counterrotation reduces the torque needed to reorient the station and reduces gyroscopic resistance to external disturbances. A zero momentum readout is not a stability certificate. NASA's [advanced station dynamics study, section 6](https://ntrs.nasa.gov/api/citations/19880017013/downloads/19880017013.pdf#page=162) describes this tradeoff. Check rotor imbalance, bearing loads, flexible spine bending and torsion, and resonance during speed changes. At 0.9 RPM the once-per-turn excitation is 0.015 Hz. Include harmonics and any forces from periodic alignment of structures. Natural frequencies require stiffness, mass and damping data.
- **Spacing check for a rigid baseline only.** For three identical thin hoops of mass m each at axial positions −d, 0, +d, I_axis = 3mR² and I_transverse = 1.5mR² + 2md². The spin axis remains the largest-inertia axis for d < √(3/4)R. This is a useful comparison for a locked assembly. Independent rotors need a coupled dynamics model. In the multilevel disk the relevant radius is the mass-weighted root-mean-square radius, and finite depth and spine mass also matter. [NASA's station dynamics experiments](https://ntrs.nasa.gov/api/citations/19620004924/downloads/19620004924.pdf#page=76) examine wobble from moving masses and docking.
- **Loads.** An uncompensated 10 tonne load at a 1 g rim requires 98.1 kN of inward force. This is the load's support force, not a calculated bearing reaction. Analyze each disk's balance separately. Opposite offsets on different disks can still form a bending couple. Monitor mass distribution, vibration and joint temperature.
- **Transfers.** Move cargo radially to an inner transfer collar and match speed before latching to the spine. At a 10 m radius a 1 g disk moves at 0.99 m/s relative to a stationary spine, or 1.98 m/s relative to an opposite disk. At the outer rim that last difference is 198 m/s. The zero-radius centerline has zero tangential speed, but a finite hatch still rotates. [NASA's rotating station configuration study](https://ntrs.nasa.gov/api/citations/19880010196/downloads/19880010196.pdf#page=92) considers hub transfer and spoke elevators.
- **Clearance.** The terminal fittings reach z ≈ −45.5 m, and loaded rail cars reach about +35.4 m. Equal orientations need more than 80.9 m center spacing just to separate these axial envelopes. At the selected 200 m pitch that leaves about 119 m before deflection or maintenance allowances. The earlier single-disk carrier extends to −141 m on approach. Replicating that approach inside the stack would put operations between moving structures. Use one end dock with a clear approach and transfer down the spine. Check swept volumes including hatches and service vehicles before selecting a final pitch.
- **Maintenance.** Give each interface replaceable bearing and drive segments, redundant power and data paths, isolatable pressure boundaries and access for inspection. Plan a controlled stop of one rotor and a separate response to a seized joint. Verify whether pressurized transfers can use a speed-matched vestibule and static seals while latched. [ISS rotary joint experience](https://ntrs.nasa.gov/citations/20150003053) documents race damage and lubrication work on a much smaller, slower joint. It does not establish a service interval for this concept.

## Three disks with equal rim gravity

The new scene places A at z = 0 and B and C at −200 and +200 m. Each side disk has radius qR. Assume each assembly has the same mass per metre of rim circumference and the same fractional distribution of mass over radius. Mass scales as q and axial inertia as q³. These are modeling assumptions. The meshes include fixed-size machinery and do not define a mass budget.

Matching rim gravity requires each side to spin at −ω/√q. Its momentum relative to A is then −q^(5/2). For two sides to cancel A, 2q^(5/2) = 1, so q = 2^(−2/5). At the default 1,000 m and +0.90 RPM, each side has radius 757.86 m and rate −1.03383 RPM. All rims give 0.905 g. Together they store 2.149 times the center disk’s energy.

The six steps add A, B and C in turn, explore independent signed speeds, move cargo through the shared end dock, then stop C. Each side factor multiplies −0.90/√q RPM independently. C also has a retained speed fraction. The reference momentum and energy are those of A at 0.90 RPM for the currently selected radius. Stopping C alone at the defaults leaves +0.5 reference units of rotor momentum. The spine remains stationary by assumption.

The scene samples each rotation through `spinPhase(channel, rpm, seconds)`. A separate channel tracks each walker relative to the deck. The helper integrates piecewise constant speeds, resets when scene time rewinds and returns radians. Both renderers and flight cameras use the same evaluated positions. This is a prescribed motion illustration. The transfer cycle omits payload feedback, latch mechanics and speed matching dynamics.

## Would it flip?

For a locked, rigid comparison with mass concentrated at each outer rim, let the center mass be M and each side mass qM. With d = 200 m and R = 1,000 m, the axial moment divided by MR² is 1 + 2q³ ≈ 1.871. Both transverse moments divided by MR² are (1 + 2q³)/2 + 2q(d/R)² ≈ 0.996. The shared axis has the largest moment. A small tilt does not trigger the classic intermediate-axis instability in this idealization. The result follows from mass distribution alone. See [MIT, Euler’s equations, p. 5](https://ocw.mit.edu/courses/16-07-dynamics-fall-2009/5e1d8699338146e5127080b880b906d6_MIT16_07F09_Lec28.pdf#page=5).

For independent disks, cancellation of signed momentum also cancels much of the gyroscopic resistance to a change in pointing. Model rotor and spine dynamics together before drawing conclusions about stability, especially with asymmetric cargo and one rotor parked. The lesson prescribes the axis and cannot predict tumbling.
