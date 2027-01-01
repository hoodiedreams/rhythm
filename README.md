# Rhythm

A daily planner that shows the one thing to do right now, and turns a brain dump into a schedule. By Dropout Collective.

- **Now:** what to do, and the first small step. Each block you finish lights up a stone.
- **Dump:** ramble, and it becomes tasks with a day and time.
- **Plans changed:** say what's different today, check what it heard, and the rest of the day moves around it.
- **Setup:** describe your life in your own words, or make your own blocks, days and bedtime.
- **General blocks:** group things (brush teeth, shower, eat) or give yourself options to pick from (draw, mix, skate).
- **Private:** everything stays on your device. No account, no tracking, no server.

## Put it on your own iPhone

You need a Mac, [Xcode](https://apps.apple.com/app/xcode/id497799835) 26 or newer and [Node](https://nodejs.org) 22 or newer. If your iPhone is on iOS 27, you need Xcode 27, which needs macOS 26.6 or newer.

1. In Terminal, go to this folder and run `npm install`, then `npm run ios`. Xcode opens.
2. In Xcode, choose **Settings > Accounts** and add your Apple Account.
3. Click **App** at the top of the left sidebar, then **Signing & Capabilities**. Pick your name under **Team**.
4. Plug in your iPhone, pick it at the top of the window, and press the play button.
5. The first time, your iPhone asks you to turn on Developer Mode (**Settings > Privacy & Security**) and to trust you (**Settings > General > VPN & Device Management**).

With a free Apple Account the app stops opening after 7 days. Press play again to renew it. Your data stays as long as you don't delete the app.

## Share it with TestFlight

Needs the Apple Developer Program.

1. In [App Store Connect](https://appstoreconnect.apple.com), create an app with the bundle ID `com.dropoutcollective.rhythm`.
2. In Xcode, set the device to **Any iOS Device**, then **Product > Archive > Distribute App**.
3. In App Store Connect, open **TestFlight**, add an external group and turn on the public link.
4. Paste that link into `TESTFLIGHT` near the bottom of `site/index.html` and push. The download button appears.

Upload a new build at least every 90 days, and raise the build number each time.

## The web page

Pushing to `main` publishes `site/` as the download page and `www/` as the web version at `/app/`. Turn it on once under the repository's **Settings > Pages > Source: GitHub Actions**.

## Where things are

| Path | What it is |
|---|---|
| `www/` | The app. `app.js` has the planner, dump sorting and setup screen |
| `src/native.js` | iPhone reminders, storage and sharing |
| `ios/` | The Xcode project |
| `site/` | The download page |

After changing anything in `www/`, run `npm run ios` again. Raise `rhythm-1` in `www/sw.js` when you publish a new web version.

Don't commit personal setup or backup files. This repository is public, and `.gitignore` skips files ending in `-setup.json` and `-backup.json`.
