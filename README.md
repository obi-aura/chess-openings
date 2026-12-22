# Chess Openings
1. Unzip this download on your phone or computer.
2. On github.com create a new **public** repository called `chess-openings`.
3. In the repository: Settings > Pages > Source: **GitHub Actions**.
4. Add file > Upload files: upload every file from the unzipped folder, then Commit.
5. Add file > Create new file. Name it exactly `.github/workflows/build.yml`, paste in the contents of `build.yml`, then Commit.
6. Open the Actions tab and wait for "Build app" to get a green tick (the first build may take a while).
7. On the S25 Ultra open `https://YOUR-USERNAME.github.io/chess-openings/` in Chrome, then menu > Add to Home screen > Install.

## Add the older games (do this before or after step 6)
The automatic download only covers The Week in Chess from issue 920.
1. Download the over-the-board PGN files of Lumbra's Gigabase (lumbrasgigabase.com, CC BY-NC-SA 4.0).
2. In your repository: Releases > Create a new release, tag it exactly `games`, attach the .7z, .zip or .pgn files (under 2 GB each), Publish.
3. Actions > Build app > Run workflow.

Every game found with both players 2400+ is counted, for the first 15 moves of each side. For personal use.
Engine: Stockfish 17.1 lite (GPLv3, see STOCKFISH-LICENSE.txt, source at github.com/nmrugg/stockfish.js). chess.js is BSD-2 licensed.
Progress is stored on your phone; clearing Chrome's site data erases it.
