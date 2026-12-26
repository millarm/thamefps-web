# Thame in a browser

Fly over Thame, land on a bicycle and ride anywhere. It runs in any browser with WebGL 2, on a computer or a phone, with nothing to install.

The town itself is the model from [millarm/thamefps](https://github.com/millarm/thamefps), the Mac game. This project only holds what the browser version needs.

## Run it

`site` is a complete static website. Serve that folder with any web server:

    cd site && python3 -m http.server 8000

Then open <http://localhost:8000>. To put it online, publish the `site` folder to any static host. There is no build step.

## Ride

| | Keyboard | Touch |
| --- | --- | --- |
| Pedal, brake, steer | W, S, A, D or the arrows | Drag on the left |
| Faster | Shift | Faster |
| Look around | Drag | Drag on the right |
| Map and places | M | Press the small map |
| Saddle view, bell, turn round, sound | V, B, R, N | Buttons |

Gamepads work too: triggers to pedal and brake, sticks to steer and look.

## How it fits together

| Folder | What it does |
| --- | --- |
| `site` | The page. `js/town.js` streams the town, `js/shaders.js` draws its materials and light, `js/ride.js` moves the bike, `js/bridges.js` keeps it on the right level where a road crosses the Phoenix Trail and `js/main.js` ties them together. |
| `site/data` | The packed town, about 88 MB. The page loads about 15 MB to open, then fetches streets as the bike nears them. |
| `export` | Compiles the Mac game's own scenery code on Linux, against small stand-ins for Apple's frameworks, and writes out every mesh. |
| `pack` | Cuts that export into 80 m tiles with a full mesh, a layer of small parts, a simplified distant mesh, and foliage. |

## Measure visits and rides

`site/js/metrics.js` sends anonymous counts to [PostHog](https://posthog.com), in its EU region. The settings at the top of that file hold the project key, which is public by design, and the addresses that are counted. A fork must put in its own key, or leave it empty to send nothing.

| Event | When | Properties |
| --- | --- | --- |
| `$pageview` | The page opens | PostHog's own, such as browser and referrer |
| `town loaded` | The opening download is done | `seconds`, `phone` |
| `ride started` | Start riding is pressed | `phone` |
| `road ridden` | Every minute of riding, and when the page is left | `road`, `metres` since the last report |
| `place chosen` | A jump from the map | `place` |

- **Visitors:** unique users of `$pageview`.
- **Distance cycled:** the sum of `metres` on `road ridden`.
- **Popular roads:** the same sum broken down by `road`, or unique users by `road`.

Distance counts towards the nearest named road up to 6 m beyond its carriageway, so riding on the pavement counts too. The rest is `Away from named roads`. Jumps across the map add nothing.

It uses PostHog's [cookieless mode](https://posthog.com/docs/privacy/cookieless-tracking), which keeps nothing in the browser. **Turn on "Enable cookieless tracking" in the PostHog project's web analytics settings, or PostHog drops every event.** Its limits: a visitor who returns on another day counts as a new one, and events carry no country. Visitors can turn counting off on the opening screen, which stores only that choice. Do Not Track and Global Privacy Control are respected.

## Update the town

After a change to the Mac game's model, on Linux with Swift 6, `libcairo2-dev`, Python 3 and Node 22:

    npm install
    export/build.sh ../thamefps /tmp/town
    node pack/pack.mjs /tmp/town site/data /tmp/thame-export/app/Resources

The first command after `npm install` takes about two minutes and needs 1.3 GB of space for the export. The Mac game's list of source functions changes over time, so `export/prepare.py` stops with a message when something it adjusts is no longer there.

## What differs from the Mac game

- Windows, cars and water reflect the sky and a simple line of buildings. The Mac game has 90 MB of baked street reflections, which would be too much to download.
- Positions are rounded to 2 mm. Distant buildings are simplified to within about 20 cm.
- Shop lettering uses similar open fonts, because the export runs without Apple's.
- There is no combat, and no drone. It is only for travelling around.
- The bicycle, its rider and the way it handles are invented for this version.

## Streets rebuilt here

`export/streets` replaces some of the Mac game's generated fronts before the export. Heights come from the lidar roofs that the game already uses. Lettering, colours and opening sizes are read by eye from photographs, so treat them as approximate.

To add a street, put `Name.swift` in that folder with `enum Name` and any of the functions `draw`, `ground`, `clear` and `fit`. `export/prepare.py` finds it, so no shared file needs an edit. Record what is seen, what is inferred and every source in `export/streets/notes/Name.md`.

- **Buttermarket.** Twenty fronts, following photographs except Nos 4, 5 and 19 and the back of No. 20, which are inferred. The road width, pavements, yellow lines, lamps and signs are placed by eye. Shops change, and the photographs come from different years.
- **North Street.** Zen, Timpson, the barber's, the former Two Brewers with its two neighbours, No. 59 and the three cottages by Bull Lane follow photographs or listing texts. About 45 m of the east side is missing from OpenStreetMap. Its outline comes from OS OpenMap Local and its houses are inferred. So are the library front and the rest of the west terrace.
- **Elms Park.** Two unbroken hedges replace scattered bushes. The one along the northwest side, about 155 m, is visible in Esri World Imagery dated 29 April 2025 (0.34 m resolution). The one behind the Park Street gardens, about 65 m, is inferred: tree shade hides the ground there in that image, but the lidar shows low growth along most of the line. Positions and heights are estimates, guided by the lidar bushes that the game already had, because the image sits up to 2.5 m off the map. The hedge between the play area and the school was already in the game and matches the image. The bushes on the southwest side stand apart in the image, so they stay as they were.
- **Hedges across the town.** About 26 km, in `export/streets/TownHedges.swift`. Positions follow Esri World Imagery. Heights, widths and the openings for riding through are estimates. The [notes](export/streets/notes/TownHedges.md) say what was seen and what was inferred.
- **Wenman Road.** Sixteen buildings from the flats by Bertie Road to Kille House follow letting photographs and two oblique aerial views, with their forecourts, parked cars and a row of verge trees. Window counts, door positions and colours are read by eye. The four low units near the bend are seen only from the air, and the backs of the works are inferred. Which spaces hold cars is invented.
- **Youens Drive.** Both arms, Blackmore Close, the houses round the green and the group beside the Phoenix Trail path. The old fronts often sat on a side or back wall, because a front broken by a set-back garage was not recognised as one. About 56 outlines and 8 detached garages now face their road, path or green. Estate agents' photographs, one of them with a floor plan, show No. 10, No. 37, the terrace at No. 51, a three-storey pair and the linked houses facing the green. Many door and gable positions follow the Mac game's own viewed notes. The other house types repeat those patterns and are inferred, as are the back walls, drives, garage doors, door colours and the lane along the west side of the green houses. Jane Morbey Road, John Fulkes Avenue and Staggs Road have no houses in the map data and are unchanged.
- **Priest End and The Prebendal.** From Rycote House and the farmhouse, past the Old Crown and up the lane to the lodge and gatehouse. Photographs show the fronts of the gatehouse, the battlemented lodge, Stribblehills, the Old Crown, Nos 1, 2, 10, 12 and 14, Priest End Farmhouse, 8 Rycote House, Weslans and one brick house in the field below the church. Window counts, spacing, colours and stonework are read by eye. The Prebendal house, chapel and solar stand behind trees, so only parts of them are seen in photographs: their stone, tiles, chimneys and the chapel's three east lancets are real features, the house roofs follow the aerial view, and most of the other windows and doors are inferred. The brick house behind Nos 1 and 2 is known from oblique aerial views. Backs, side walls that no photograph shows, wall heights, the farmhouse barn and the planting beside the lodge are inferred. The survey had taken the road end of No. 2 for a tree, so its position there is estimated from photographs.
- **Chinnor Road bridge.** The two blocks of flats at Phoenix Court, their car park, and the overgrown stores between the lane and the road. The south fronts and the lane side of the stores follow estate agents' photographs. The north fronts follow the Mac game's own viewed notes. The ends, the west side, the shrubs on the bank, the railing's line and the parked cars are inferred. The survey had taken the creeper over the stores for a building with white walls that closed part of the pavement, so its outline is now narrower. That is an estimate from Esri World Imagery and the photographs.
- **Greyhound Lane and Greyhound Walk.** Waitrose, the row of shops at Nos 3 to 10 Greyhound Walk and the flats at Yeats Lodge. Photographs show the car park front of Waitrose, with its entrance gable, dormers, covered walkway, round corner and hearing clinic, and the shopfronts in the walk. The roof shapes and the places of the dormers and timber gables follow the aerial view, whose roofs lean a few metres because it was not taken from straight above. A planning report describes the lane side of Waitrose as a large blank wall, and a council report records a sign there; its gable, brick panels and door are inferred. So are the yard side, the trolleys and flowers, the windows beside the café at No. 2 and all heights. Photographs show the materials, gables and dormers of Yeats Lodge, but the order of its bays is approximate and its courtyard side is inferred. Shop names are those photographed about 2024, and No. 6 is shown without a name.
- **The estates south of Jane Morbey Road and Wenman Road.** Sixteen roads from Henry Blyth Gardens to Hode Garth, with 426 homes, garages, gardens and footways, in place of plain blocks. Roads follow OpenStreetMap. Buildings follow OpenStreetMap and Esri World Imagery. Street View showed the kinds of house on most roads, and a rule shares them out, so a single house may differ from the real one. Heights, windows, fences, trees and cars are inferred. See the [notes](export/streets/notes/SouthEstate.md).

## Sources

The model's sources, and what in it is measured or estimated, are recorded in the [Mac game's README](https://github.com/millarm/thamefps#readme).

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/). The packed town in `site/data` is derived from it.
- Contains Ordnance Survey data © Crown copyright and database right 2026.
- [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9) (Esri, Vantor, Earthstar Geographics), looked at to see where the hedges are, what stands beside the Chinnor Road bridge, and how the roofs lie at Priest End, The Prebendal, Waitrose and Greyhound Walk, and to place houses south of Jane Morbey Road. No imagery is included here.
- Contains Environment Agency lidar, © Environment Agency copyright and/or database right.
- Surface scans from [Poly Haven](https://polyhaven.com/license), CC0.
- Geograph photographs, used as references only and not included here, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/): David Lally [1146718](https://www.geograph.org.uk/photo/1146718), [1146727](https://www.geograph.org.uk/photo/1146727), [1146731](https://www.geograph.org.uk/photo/1146731), [1146737](https://www.geograph.org.uk/photo/1146737); Steve Daniels [1414299](https://www.geograph.org.uk/photo/1414299); Gordon Griffiths [1670262](https://www.geograph.org.uk/photo/1670262); Des Blenkinsopp [3329443](https://www.geograph.org.uk/photo/3329443), [3738428](https://www.geograph.org.uk/photo/3738428); Roger Templeman [3690236](https://www.geograph.org.uk/photo/3690236), [3691771](https://www.geograph.org.uk/photo/3691771); John Lord [3877450](https://www.geograph.org.uk/photo/3877450); Bill Nicholls [3921934](https://www.geograph.org.uk/photo/3921934), [3924925](https://www.geograph.org.uk/photo/3924925), [3924929](https://www.geograph.org.uk/photo/3924929), [3924937](https://www.geograph.org.uk/photo/3924937), [3924941](https://www.geograph.org.uk/photo/3924941); P L Chadwick [5612270](https://www.geograph.org.uk/photo/5612270), [5617880](https://www.geograph.org.uk/photo/5617880).
- Letting photographs of Wenman Road, viewed as references only and not included here: [Thame Business Park brochure](https://s3-eu-west-1.amazonaws.com/agents-society-assets-files/d7d811c9ef75e37b9bf9132fadb892da-thame-thame-park-business-centre-brochure.pdf), [4 Jefferson Way](https://www.fieldscommercial.com/s/properties/358213-4-jefferson-way-thame), [Kille House](https://www.fieldscommercial.com/s/properties/63922-kille-house-chinnor-road-thame) and [Samuel House](https://www.fieldscommercial.com/s/properties/63990-samuel-house-chinnor-road-thame).
- Sale listings for Phoenix Court, viewed as references only and not included here: [ground floor flat](https://www.rightmove.co.uk/properties/161718605) and [second flat](https://www.jnp.co.uk/property/flat-for-sale-phoenix-court-thame-ox9-id-jpr250168).
- Photographs of Priest End and The Prebendal, viewed as references only and not included here: British Listed Buildings pages for [The Prebendal](https://britishlistedbuildings.co.uk/101368778-the-prebendal-thame), [its solar](https://britishlistedbuildings.co.uk/101047943-solar-and-attached-wall-approximately-15-metres-south-west-of-the-prebendal-thame) and [chapel](https://britishlistedbuildings.co.uk/101180882-chapel-approximately-10-metres-south-of-the-prebendal-thame), [the Old Crown](https://britishlistedbuildings.co.uk/101047967-the-old-crown-thame), [Stribblehills](https://britishlistedbuildings.co.uk/101285250-stribblehills-thame), [No. 1](https://britishlistedbuildings.co.uk/101180823-1-priest-end-thame), [No. 2](https://britishlistedbuildings.co.uk/101047942-2-priest-end-thame) and [the farmhouse](https://britishlistedbuildings.co.uk/101180842-priest-end-farmhoue-thame); Geograph [4130183](https://www.geograph.org.uk/photo/4130183) by Stefan Czapski and [165555](https://www.geograph.org.uk/photo/165555) by Edward Farrow, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/); and estate agents' sale photographs of the houses.
- Photographs of Waitrose and Greyhound Walk, viewed as references only and not included here: [Bob Denton’s Greyhound Walk page](https://bobdenton.com/thame/greyhound-walk/), [Thame Town Council’s refurbishment notice](https://www.thametowncouncil.gov.uk/2025/05/29/waitrose-refurbishments/), the [letting details for 6 Greyhound Walk](https://s3-eu-west-1.amazonaws.com/agents-society-assets-files/pdf/9a3fef24300925943c56d5d28a6d8d33.pdf) and sale photographs of [Yeats Lodge](https://www.onthemarket.com/new-homes/developers/development/yeats-lodge-60943) ([second set](https://www.guildproperty.co.uk/property-for-sale/thame/ox9-3ly/4227588)). Written descriptions of the lane side: the [2016 police station appeal report](https://assets.publishing.service.gov.uk/media/5a7ffbf540f0b62305b8878d/16-01-20_DL_IR_Thame_Police_Station_SOxfordshire_2221828.pdf) and the [2025 signage report](https://www.thametowncouncil.gov.uk/wp-content/uploads/2025/05/1975-Policies-Key-Issues-Report.pdf).
- [three.js](https://threejs.org) and [meshoptimizer](https://meshoptimizer.org), MIT licence, in `site/lib`.
- [posthog-js](https://github.com/PostHog/posthog-js) 1.467.13 (the slim build without external scripts), Apache 2.0 and MIT licences, in `site/lib`.
