# East side and industrial roads

Eleven places that a comparison with street photographs found wrong. Plans come from OpenStreetMap and most heights from the surveyed roofs. Yards, tracks and fences are placed from an aerial view, which sits two or three metres off the map, so their edges are approximate. No photograph is copied here.

## Seen

| Place | What is seen | Drawn as |
| --- | --- | --- |
| Walker Drive | No tower. Brick houses whose gardens back on the road behind a brick wall | The survey's thin four-storey block 9000000985 is left out. Lacey Drive 766648694 is four houses with a plain end wall, and 766648899 is six houses facing the other way, with a garden wall |
| Bandet Way | Brick units, a blue roller door and fascia, a concrete yard with no kerbs | 766642632 rebuilt, kerbs and grass removed, concrete, pallets and cars |
| Lupton Road | Palisade fences and concrete yards | Fences on the frontages, yards up to the pavement |
| Station Yard | Containers, parked cars and stacked goods, no kerbs | Containers, pallets, cars, paved strip and a hedge. Three small survey buildings here were really containers or a wall |
| Chinnor Road | North row of brown-red brick with small gabled porches and a blank gable | 9321913586 rebuilt as cottages with a hedge |
| Essex Road | Tower House with its corner turret; a white roughcast gabled house behind a long white wall | 766652372 and 766731148 rebuilt. Store 766736394 is not there and is removed |
| Newbarn Close | Pale workshop with a green fascia, a lane between boards and a brick wall | 766655149 rebuilt, with fences and parking |
| Horseshoes Place | Lane between a board fence and a hedge, brick homes beyond | Fence, hedge and brick walls |
| Charles Jones Road | Separate houses, one with a dark roof and a white bay on both floors, paved fronts | 9600000015 and 9640000543 drawn as two houses, garages behind, paved parking on the road |
| Howland Road | Brown brick garden wall, homes behind, white and blue sheds and offices, blue palisade fence, green sign | All of these. Two plain distant sheds in the same place are left out |
| Cotmore Field | A gravel track with a field gate and rails, not a road | Track, rails, gate standing open. Kerbs, pavement and tarmac removed |

## Inferred

- Numbers and sizes of windows, door sides, porch details, most colours, and all backs that no photograph shows.
- Where each car, pallet and container stands, and container colours.
- Heights and window rows of the Howland Road sheds and offices, and the wording on the green sign.
- The gate at Cotmore Field is drawn open so that a bicycle can pass.
- Parking in front of the two rows 9600000077 and 9600000078. They stay as rows, because their gardens look like those of a row from above.

## Left as it was

- A tan brick unit with green doors reported on Lupton Road was not matched to a building. 729714150 keeps the front that letting photographs show.
- A building near the bend of Charles Jones Road, seen from the air, is not on the map and is not drawn.
- 9000000749 and 766732239, and the hatched centre markings on Chinnor Road.

## How the kerbs are removed

Kerbs and pavements come ready made with the map, so `EastLanes.open` cuts them out inside a few plots, and `prepare.py` puts that call into the copied game sources. `EastLanes.near` leaves out the two distant sheds in the same way.

## Sources

- Geograph Britain and Ireland, viewed only: 3433537 (Tower House), 3433518, 4875541, 5492840, 5501026, 5678855, 6078251, 6078255 and 6078261 (Walker Drive and nearby), 8246716 (Howland Road).
- Street-level photographs and Esri World Imagery, viewed only.
- Building plans © OpenStreetMap contributors, ODbL.
