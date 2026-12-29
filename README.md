# Four Crowns

Animated 3D chess for four players on a 12×12 board, played in the browser.

Four original fantasy peoples take the field, each with its own warriors, beast riders, spellcasters, stronghold, queen and king:

| Seat | People | Knights ride |
| --- | --- | --- |
| Red, south | **Emberhorn**, ram-horned smiths of the fire mountains | ember salamanders |
| Blue, west | **Tidecourt**, finned folk of the deep reef | giant seahorses |
| Gold, north | **Sunhive**, winged beetle folk | horned beetles |
| Black, east | **Nightcap**, mushroom folk of the dark moor | moor snails |

![The opening position](docs/screenshot.jpg)

## Play

Open `index.html` in a current browser. There is nothing to install or build, and it works offline.

Each of the four seats can be a person (sharing one screen) or a computer player at one of three levels.
Click a piece, then a marked square. Drag to turn the view; scroll or pinch to zoom.
With the board focused, the arrow keys, Enter and Escape also work.

## Board and pieces

![The 12×12 board with all four armies, above close-ups of the king, queen, bishop, knight, rook and pawn of each people](docs/board-and-pieces.jpg)

## Rules

- Armies sit on the four sides, centred, 90° apart. Play goes clockwise: red, blue, gold, black. All 144 squares are in play.
- Pieces move as in ordinary chess, including castling and en passant. Pawns march straight ahead and promote on the far edge.
- No captures in the first round, because neighbouring flank pawns start in contact.
- A player who is checkmated when their turn comes is out. So is one with no legal move, except that when two remain it is a draw.
- If one rival's move exposes another's king, the next player may simply take it.
- Fallen armies turn to stone: they block squares and can be captured, but no longer attack.
- The last king standing wins. Bare kings, threefold repetition, or fifty rounds without a capture or pawn move is a draw.

## Code

| File | Contents |
| --- | --- |
| `js/engine.js` | Rules and computer player; no page dependencies, also runs in a Web Worker |
| `js/pieces.js` | The figures, modelled in code |
| `js/world.js` | Board, scenery, camera, animation |
| `js/game.js` | Turn flow, saved games, page controls |
| `js/sound.js` | Synthesised sound effects |

Run the engine tests with `node --test tests/*.test.js`.

Third-party: [three.js](https://threejs.org) r159 (MIT) in `vendor/`; Grenze and Grenze Gotisch (SIL Open Font License) in `fonts/`.
