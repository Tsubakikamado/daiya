# Daiya

Time-distance diagrams for railway lines, in the browser. Enter the stations and the trains, and Daiya draws the diagram and marks every place where two trains get in each other's way.

*Daiya* (ダイヤ) is what Japanese railways call this diagram, and the timetable itself.

![Madrid–Barcelona example with two conflicts](docs/screenshot.png)

**[Open it in your browser](https://tsubakikamado.github.io/daiya/)**

## Run it

Use it [online](https://tsubakikamado.github.io/daiya/), or download the repository and open `index.html`. There is nothing to install or build. Your line is kept in the browser, and you can save it to a JSON file.

Two examples are included:

- **Madrid – Barcelona**: double track, trains at different speeds. It opens with two conflicts at Calatayud. Drag train R1 one minute to the left and they disappear.
- **Enoden, Fujisawa – Kamakura**: single track, with trains crossing at the passing loops. Move either service by a minute or two and see what happens.

## What it checks

| Conflict | When it is reported |
|---|---|
| Headway | Two trains in the same direction enter or leave a section closer together than the minimum headway |
| Catching up | A faster train reaches a slower one between stations |
| Single track | Two opposing trains are in the same single-track section |
| Station tracks | More trains are at a station than it has tracks |

You can drag trains to retime them, repeat a train at a fixed interval, and export the diagram as SVG or PNG. The interface is in English and Spanish.

## Limits

- Each train runs at a constant speed between stops. Acceleration and braking are not modelled, so use an average running speed.
- The minimum headway is one value for the whole line. There are no signals or block sections.
- Platform length, junctions and rolling stock turnarounds are ignored.

Station positions in the examples are approximate. Track counts, speeds and timetables are simplified and are not the real services.

## Code

`src/core.js` holds the timetable and conflict logic and does not touch the page. `src/app.js` is the interface. The tests need Node 18 or later:

```
node --test
```

## Licence

MIT
