# Repframe

A 3D exercise library that runs on your own computer. Paste a YouTube link or choose a video, and the mannequin copies the movement.

**[Try the demo](https://abhay-error.github.io/repframe/)** in your browser, with nothing to install. Web search and music need the installed app.

![The Repframe home screen with a 3D mannequin doing a back squat](docs/home.jpg)

- **45 built-in exercises** with highlighted muscles, equipment and steps. Drag to rotate; export PNG or video, also on green or transparent backgrounds.
- **3D from video.** Body tracking runs in your browser, finds one repetition and loops it.
- **Search** YouTube, Free Exercise DB, wger and Wikipedia, and save what you find.
- **Music** from Spotify, YouTube, SoundCloud and Apple Music links, or your own files.
- **No install step and no packages.** One small Node server and plain JavaScript.

![The exercise library](docs/library.jpg)

## Start

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
./start.sh
```

On a Mac you can also double-click `Start Gym App.command`. On Windows, run `node server.mjs` and open http://localhost:4173.

## Copy a movement from video

1. Open **Find exercises**, then paste a YouTube link or choose a video file.
2. For YouTube, play the video to a clear view of the whole body, press **Copy movement** and share the current tab. This needs Chrome or Edge on a computer, because web pages cannot read a YouTube player directly.
3. Check the result, pick the equipment and muscles, and add it to your library.

One person, a steady camera and the whole body in view work best. Two full repetitions are enough. Depth is estimated from a single camera, so treat the result as an illustration and not as coaching advice.

The body tracker (about 25 MB) is downloaded from jsDelivr and Google the first time. Video frames are never uploaded. Only joint directions are saved, never the video.

## YouTube search

Pasting links works straight away. Searching YouTube inside the app needs a free key:

1. Enable [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) in Google Cloud and create an API key.
2. Copy `.env.example` to `.env` and put the key after `YOUTUBE_API_KEY=`.
3. Restart the app. The free quota covers about 100 searches a day, and repeated searches are cached.

## Your files

| Folder | What it holds |
| --- | --- |
| `data/` | Saved exercises and playlists, and the downloaded exercise database |
| `music/` | Your own audio files |
| `packs/` | Exercise video packs you have the rights to use: JSON profiles with their videos beside them |

Git ignores all three, and `.env`. The server only accepts requests from your own computer.

## Code

| File | Purpose |
| --- | --- |
| `public/exercises.js` | Exercises and the two key poses of each movement. Add a row to add an exercise. |
| `public/body.js` | Skeleton, anatomy and equipment |
| `public/figure.js` | WebGL2 renderer |
| `public/capture.js` | Video to 3D movement |
| `public/infer.js` | Picks the animation that fits an exercise name |
| `public/ui.js`, `app.js`, `discover.js`, `music.js` | Interface |
| `lib/sources.mjs`, `server.mjs` | Outside searches and the local server |

`npm test` runs the checks. Add `?demo` to the address to see the version that runs without the server.

## Credits

- [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), public domain
- [wger](https://wger.de), exercise data and media under CC BY-SA, credited on each exercise
- [Wikipedia](https://www.wikipedia.org), text under CC BY-SA
- [MediaPipe](https://github.com/google-ai-edge/mediapipe) pose tracking, Apache 2.0, loaded at run time

Exercises you save from these sources keep their own licenses. Videos and music belong to their owners.

## License

[MIT](LICENSE). Contributions are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).
