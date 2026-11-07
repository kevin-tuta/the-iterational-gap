# Music for the big screen

Put songs in here and they show up in the big screen's music menu (the button next to the note, top right),
next to the built-in tunes.

```
music/
  Lofi/                  a genre
    Study beats/         a playlist in it
      01 Morning.mp3
      02 Rain.mp3
    Late night/
      ...
  Party/
    Dance.mp3            songs straight in a genre folder make a playlist named after the genre
```

- Folders inside a playlist play as part of it, folder by folder.
- Songs play in file-name order (put numbers in front to choose it: "2" comes before "10"), or shuffled with
  the Shuffle switch in the menu. A genre with more than one playlist also gets "All <genre>".
- Song titles come from the file names, without the track number: "03_Rainy_day.mp3" shows as "Rainy day".
- Files: mp3, m4a, aac, ogg, opus, wav, flac or webm, under 25 MB each (mp3 or m4a works in every browser).
- Names starting with "." or "_" are skipped.

The build copies them into the app: double-click `rebuild.command` in this folder (or run `pnpm client:build`),
then refresh the big screen. `./music/rebuild.command --deploy` also uploads them to the server. With `pnpm client:dev`
running, new songs appear on the next refresh.

The songs themselves are not stored in git (see .gitignore): they are big, and their licences are yours to check.
`pnpm deploy` from this machine uploads them with the app. Only use music you have the right to play this way,
such as tracks under the Pixabay Content License, or CC BY tracks with credit.
