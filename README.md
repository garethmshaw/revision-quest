# Revision Quest

A static revision website: game-style levels with videos, rule cards, step-by-step worked examples,
"your turn" questions, a three-level worksheet (online or in an exercise book) and boss battles.
Answers are never shown to students; a parent password unlocks the answer key.

## Put it on GitHub Pages

1. Create a new repository on GitHub (it can be public: the answers are hashed and encrypted).
2. Upload everything in this folder to the repository's main branch (keep the folder structure).
3. In the repository: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   choose **main** and **/ (root)**, then Save.
4. After a minute the site is at `https://<your-user>.github.io/<repo-name>/`.
5. On a phone or tablet, open that address and use **Add to Home Screen** to install it as an app.
   It then works offline for anything already opened.

You can also open `index.html` straight from the folder to try it. Everything works except the
parent unlock in some browsers (that needs the https address) and offline install.

## Folder map

| Folder | What it holds |
| --- | --- |
| `index.html` | The app shell |
| `app/` | The engine (`app.js`), styles, answer checker (`check.js`) and icons |
| `content/` | One data file per level, plus `catalog.js` (subjects and courses) and `parent.js` |
| `assets/` | Printable PDFs, slide decks and images for each level |
| `sw.js`, `manifest.webmanifest` | Offline support and app install |

Do not edit files in `content/` by hand: they are made by the build script in the private
authoring kit. Answer sheets and mark schemes are deliberately not included here.

## Locks

* **Answers** are never shown to the student. The **Parent** button (top right) asks for the parent
  password, then shows every answer and lets you mark the questions done on paper.
* **Levels** open one at a time: a level unlocks when the level before has its boss battle (or
  progress test) beaten with 60% or more. In parent mode you can unlock a single level from its page,
  or every level from the home page, and put them back in order later.

## Progress

Progress is saved in each browser (on the device the student uses). Clearing browser data resets it.
