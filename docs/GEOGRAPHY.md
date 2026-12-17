# Planetary geography

Start a fresh universe to see the new terrain. The game records the terrain version in each universe and carries it across jumps. Existing universes keep their original ground, roads and towns. Cloud worlds still have floating decks.

## Exploring a planet

In space, open the ship's navigation map and choose a star and a world. Select its survey image to enlarge it. Move the pointer across the map or use the arrow keys to read coordinates, approximate elevation or water depth, and regional conditions. North is up. Press Escape once to shrink the map.

The survey covers the entire sphere. A pixel near a pole represents less area than one on the equator, so the coverage estimates weight each row by the cosine of its latitude. Ocean coverage includes frozen seas. Ice coverage includes both perennial sea ice and permanent snow on land. They can add up to more than 100%.

To revisit the six worlds from the tour, launch a temporary session with `?auto=new&store=mem&seed=00c0ffee00b0a7e5&hour=13` on the game URL. This session uses memory for game saves. The following system and body indices start at zero.

| World | System | Body | Ocean | What to look for |
| --- | ---: | ---: | ---: | --- |
| Tholalv Minor | 0 | 3 | 67% | Forested coast near x −7,130 m and z −1,600 m |
| Galisorth Minor | 1 | 1 | 76% | Fragmented island groups |
| Dalxarr II | 4 | 5 | 97% | Isolated land in a deep ocean |
| Kralsysk | 3 | 1 | 3% | Arid basins and bare poles |
| Dorsalsk | 3 | 0 | 49% | Mountain belts and alpine snow |
| Keensyar | 0 | 0 | 68% | Sea ice at 67° N, 56.8° E |

## How the model works

- **Geology.** Each world has its own continental scale and coastal fragmentation. Relative motion at the boundaries of spherical plates influences mountains, island arcs, trenches and rifts. This uses the relationships described by the [USGS on plate boundaries](https://pubs.usgs.gov/gip/volc/environments.html). The model estimates present-day relief in a single pass. Plates do not migrate over time.
- **Oceans.** The world type sets a range of possible ocean areas. The generator samples 1,024 directions distributed across the sphere to choose a sea level. Local hills, erosion and coastlines change the final measured fraction. The starting district keeps a buildable core, blending into regional topography over the first several kilometres.
- **Poles.** The planet's actual rotation axis determines latitude. Temperature varies with latitude, elevation and maritime influence. A simplified summer warming term accounts for axial tilt when estimating perennial ice. See [NASA on sunlight and latitude](https://science.nasa.gov/earth/earth-observatory/climate-and-earths-energy-budget/) and [the seasons on other planets](https://science.nasa.gov/helio-and-you-seasons-on-earth-mars-and-beyond/). Sea ice supplies a solid walking surface. Its submerged underside and currents are not simulated.
- **Rain.** A simplified model of [atmospheric circulation](https://www.noaa.gov/jetstream/global/global-atmospheric-circulations) estimates prevailing winds. Upwind samples 88 km and 490 km away test for moisture from the ocean and barriers that create [rain shadows](https://science.nasa.gov/earth/earth-observatory/oregon-rain-shadow-79247/). These conditions influence local vegetation, the treeline, and the chances of rain and snow.

The globe, the survey chart and the ground share the same geography. On foot the game interpolates regional climate on a 2,048 m grid and adds local landforms, roads, river cuts and building foundations. The orbital survey omits these small-scale changes. Treat its readings as regional estimates.

Run `node tools/test.mjs geography` for a repeatable survey, including polar conditions, map coverage, starting towns, cache separation and crossings between faces of the globe.
