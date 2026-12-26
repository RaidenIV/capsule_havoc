# Capsule Havoc

Extract the whole ZIP and open **index.html** in Chrome or Edge with WebGL enabled. The game runs locally and needs no server or installation. Allow a few seconds for the startup screen, press **Enter**, click **Start Game**, then choose either character.

Move with WASD or the arrow keys. Attacks fire automatically. Use Shift to dash after unlocking it. Esc pauses the run, Tab opens the tuning panel, and M toggles sound.

## Editing the game

The editable code is in `src/`. The game uses the included HTML, CSS, and original art and audio. The files `game.js`, `styles/fonts.css`, and `THIRD-PARTY.txt` are generated. Run these commands in the extracted folder with Node.js and npm installed to rebuild after editing the JavaScript or audio.

```sh
npm ci
npm run build
```

The build refreshes the local game and creates a self-contained copy at `dist/Capsule Havoc.html`. The first dependency install needs network access. Playing the game does not.

## Repair notes

The supplied state and panel modules referenced a different editor and missing files. They were replaced with modules for this game's arena, pause menu and controls. The old G52 editor preset is retained for reference and is unrelated to the arena settings. The tuning panel imports JSON created by its own Export JSON button.

The offline build includes Three.js 0.160.0, Inter and Orbitron. See THIRD-PARTY.txt for their licenses.
