# ORBIS

A persistent, procedurally generated science-fiction universe, played in third person.
You are one ordinary person living in it.

**Milestone 6** (this build): one planet surface and one generated settlement with enterable
buildings, about 320 residents living scheduled daily lives (who step around you) and whose lives move on
(births, deaths, moving house, new arrivals, changing jobs and competing with you for them), a character
born into a real family in that town, a local authority whose officers patrol, fine you, and come to arrest
you if you don't pay (stand still or run), jobs you can apply for and work (paid by the hours you actually
show up), persistent changes, and time that keeps passing while you're away.

## Run it

```sh
python3 tools/serve.py 8517        # then open http://127.0.0.1:8517
```

The app is buildless: plain ES modules plus three.js r165 from a CDN. No install step.

**Controls:** click to capture the mouse · WASD move · Shift run · Space jump · E open/close ·
hold F to force a lock · J work / civic office (job board, pay fines) · C your background · Esc menu (leave, backup, restore, world log) · F3 stats ·
Shift+T skip one hour (developer).

### Exploring living worlds

On the ground in a new universe, press **N** to open the field survey. It describes the habitat underfoot and shows the nearest animal detected within 125 m. Follow a river inland or walk out from under a forest canopy to watch the readings change.

Animals choose their home from the available food, cover, water and terrain. Look for grazers on open ground, browsers at woodland edges and gliders over broken slopes. Weather and time of day influence where they move. Rain can bring a flush of flowers, the short summer opens up alpine grazing, and lichens and ferns gradually spread across volcanic rock over local years.

On a lava field, open the survey and press **Y** to preview 28 local years of plant growth. Press **Y** again or close the survey to return to the present. The preview only changes the vegetation and ground you see. Weather, wildlife and the game clock continue at their usual pace.

The following walks run in memory on the local server. The first two visit different parts of the same planet. Existing saves keep their original plant and herd locations.

- [Sheiobriark Prime · Dry scrubland](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=dry&hour=16&system=1&planet=2)
- [Sheiobriark Prime · Freshwater fen](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=fen&hour=9&system=1&planet=2)
- [Torjals II · Rainforest clearing](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=gap&hour=9.5&system=0&planet=2)
- [Krariaenn III · Spore woodland](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=fungi&hour=10&system=3&planet=4)
- [Jujipael · Lava field](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=pioneer&hour=8.3&system=0&planet=1)
- [Tholalv Minor · Flower grassland](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=grass&hour=9.6&system=0&planet=3)
- [Keensyar · Alpine heath](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=ice&hour=15&system=0&planet=0)

### Exploring terrain

New universes use a landscape shaped by rock type, climate and connected valleys. Look for broken volcanic rims around lakes, hanging valleys along glacial inlets and sandstone shelves above the canyon floor. The planetary survey identifies major formations. Existing universes keep their original terrain so buildings, roads and saved positions stay in place.

With the local server running, try these walks using the normal controls. Each opens a temporary universe in memory and leaves your save alone.

- [Tholalv Minor · Walk the caldera rim](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=caldera&hour=8.3)
- [Kaegadrorv · Look down into mesa country](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=mesa&hour=8.2&system=2&planet=3)
- [Keensyar · Explore the glacial inlet](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=fjord&hour=15.8&planet=0)

### Outfits and weapon abilities

Helmeted suits have a flexible neck seal. The torso lining and shoulder inserts move with the skeleton. Cloth, visors and plates use different surface finishes, and plates still show impact wear.

The armoury shows a weapon’s ability, damage, effective range and zoom before purchase. Watch for special models on town shelves when shops restock each week. Take the item to the counter to buy it. Owned models keep their existing inventory IDs.

Hold the right mouse button to aim and scroll to change magnification. Upgraded optics show distance. Higher grades within a weapon family improve damage, accuracy and stability.

| Ability | Example | What to try |
| --- | --- | --- |
| Arc relay | Voss arc caster | Hit a group of exposed opponents. Each jump does less damage. |
| Plasma bloom | Grell plasma rifle | Aim beside a group. The impact bursts outward and damage falls off with distance. |
| Rail lance | Sidra rail carbine | Line up targets. Each penetration costs power, and solid cover stops the beam. |
| Focus cell | Caldera longbow | Hold aim while stationary for 0.85 seconds. A full bar gives one precise shot with 50% extra damage. |
| Overdrive | Field repeater | Sustain a burst. Every third round gets a 55% damage bonus. |
| Micro salvo | Voss micro pod | Fire three smaller rockets for one round of launcher ammunition. The card shows hull damage per rocket. |

Run `node tools/test.mjs weaponoptions items` for purchase, ability, cover and projectile checks.

### Daily life and the metro

In new universes the terrain around a settlement influences its industry, workshop signs and jobs. Offshore settlements support port trades. Distant towns follow their own local solar time for resident routines and paid shifts. Existing saves retain their original industry assignments and shift clocks.

Adults follow shifts, days off and journeys between home and their workplace. Look for coworkers taking coffee breaks outside offices, stores, hangars and workshops. At close range you can see them use their kitchen, get into and out of bed, work at desks or tend equipment. Kitchen and break props are visual and do not draw down shop inventory.

Larger towns with a suitable road corridor can support a two-stop elevated metro. Residents compare the walking route with the trip via both stations, including the wait. At the foot of the stairs press **E** to travel. **Space** skips the platform wait by advancing world time. Saving before departure returns you to the origin on load. After departure you resume by the destination stairs.

[Try the metro in Rykraen Landing](http://127.0.0.1:8517/?store=mem&auto=new&seed=48ea7887bd7e090b&visit=metro&slowz) with the local server running. This preview uses a temporary save.

### Boats

Look for a moored Tern 8 or Cormorant 12 at fishing ports, offshore towns, wide river quays and some beaches. Approach on foot or swim alongside and press **E**. From the water's edge or while swimming, **B** calls a Tern and **Shift+B** calls a Cormorant into nearby clear water. Each type has one callable boat per world.

Use **W/S** for forward and reverse thrust, **A/D** to steer, **Shift** for full power, **Space** to brake and **V** to change view. Slow down before leaving with **E**. The boat stays where you leave it. Saving at the helm puts you back aboard at rest.

The Tern needs 0.56 m of water and the Cormorant needs 1.02 m. The depth gauge reads under the centre of the hull. Watch for warnings when the bow or stern reaches shallower water. On rivers the gauge also shows the downstream current. A boat left in neutral drifts. Hold **Space** to stay put, and press **E** beside a clear quay to step ashore. The keel and cabin have to clear the riverbed and bridges. New universes get wider lower reaches and higher bridge spans. Existing saves keep the original river widths and road grades.

Look for fishing crews on the riverfront and offshore piers. Coastal freighters shuttle between neighboring water towns where the direct channel is deep enough. They slow down for a vessel in the fairway. Watch for pods and rays breaking the surface in deep water. The anglers and cargo crews are ambient activity.

Try a temporary session on the local server without changing an existing save.

- [Head upstream to Storrkouth Landing](http://127.0.0.1:8517/?store=mem&auto=new&hour=13.6&seed=18b917506ecfec1c&visit=river&slowz) and follow the bend to the left before the bridge.
- [Meet the freighter off Brorstaesk](http://127.0.0.1:8517/?store=mem&auto=new&hour=13.6&seed=c1cab9b462c13fa9&visit=shipping&slowz).
- [Launch at Tholalv Minor](http://127.0.0.1:8517/?auto=new&store=mem&seed=00c0ffee00b0a7e5&visit=marina&hour=13).

## Tests

```sh
node tools/test.mjs      # determinism, settlement + floor-plan invariants (200 seeds), seams, persistence, offline, people, law, careers, pursuit, life (10 simulated years)
node tools/e2e.mjs       # real browser + real IndexedDB: force a door, climb stairs, reload, 2 days away, get a job, work 3 days away, arrested and released, pay a fine, 120 days of town life + reload
node tools/shots.mjs     # headless screenshots → out/shots/*.png (aerial, street, door, interior, stairs, night, people, work, sleep…)
```

`e2e.mjs` and `shots.mjs` need the dev server on 8517 and Google Chrome.

## Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, address scheme, delta model, simulation tiers
- [docs/STATUS.md](docs/STATUS.md): what works, what's a placeholder, known issues
- [docs/ROADMAP.md](docs/ROADMAP.md): next steps

Every model in the game is generated in code; there are no art assets. Humanoid models
will come from the ADVENTURER project and plug in behind `js/player/avatar.js`.
