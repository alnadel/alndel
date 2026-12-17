# TCL Google TV debloat

Turns off TCL's tracking (Samba TV viewing ACR, TCL analytics and log upload), its ad and promo
pushers, the silent partner-app installer, retail-demo apps and preloaded junk. Uses
[CleanYourTV](https://github.com/Gathin23/cleanyourtv) (MIT), the most widely used project for this:
[`debloat.txt`](debloat.txt) keeps the packages that most of its 38 TCL Google TV lists disable with
nothing reported broken.

- Apps are **disabled, not uninstalled**. `restore` undoes it, and a factory reset undoes it too.
- It **keeps the stock Google TV home screen**, HDMI inputs, Live TV, the remote, the quick-settings
  panel, Chromecast, voice search, Play Store and firmware updates.
- The scripts refuse to disable the packages that break TCL sets: inputs, the remote, quick settings,
  the three TCL services that dropped Wi-Fi on one set, Google TV home and setup, Play services, MediaTek.

## Option A: from your phone (no computer)

Install [Tellyscope](https://play.google.com/store/apps/details?id=app.tellyscope)
([source](https://github.com/man15h/tellyscope)) on an Android phone on the same Wi-Fi. It pairs with
the TV's 6-digit code, matches the TV to a CleanYourTV list, shows every app before it turns any off,
and keeps an undo for each change. It can also put an ad-free launcher on the TV.

## Option B: from a computer on the same Wi-Fi

1. Install [Android SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools)
   (`adb`). Windows: unzip it and run the commands from that folder, or add it to PATH.
   macOS: `brew install android-platform-tools`.
2. On the TV: Settings > System > About > press OK on **Android TV OS build** 7 times. Then
   Settings > System > Developer options > turn on **USB debugging** and **Wireless debugging**.
3. Open Wireless debugging > **Pair device with pairing code**, and pair (the code and port change
   every time this screen opens, so use what it shows now):

   ```
   ./debloat.sh pair 192.168.100.5:<pairing port> <code>
   ```

4. Back on the main Wireless debugging screen, note **IP address & Port**. That port is different
   from the pairing port. Then:

   ```
   ./debloat.sh apply 192.168.100.5:<port>
   adb -s 192.168.100.5:<port> reboot
   ```

5. Turn **Wireless debugging** off again when you are done.

On Windows, use `powershell -ExecutionPolicy Bypass -File .\debloat.ps1` in place of `./debloat.sh`.

To keep an app, put `#` in front of its line in `debloat.txt`. The **Optional** section at the end lists
more you can turn off (YouTube Music, Ambient-mode screensaver, AirPlay, USB player...): remove the `#`.

## Undo

```
./debloat.sh restore 192.168.100.5:<port>                       # everything every run disabled
./debloat.sh restore 192.168.100.5:<port> backups/<time>        # just one run
```

Each run saves the TV's package lists to `backups/<time>/` first (not committed to git).

## The ads on the Google TV home screen itself

The big sponsored banner and "for you" rows come from the Google TV home app, which this list keeps so
nothing can leave the TV without a home screen. Two ways to get rid of them:

- **Apps only mode**: Settings > Accounts & Sign-In > your Google account > Apps only mode. No
  recommendations or ads on the home screen, but no Google Assistant and no Play Store browsing.
- **Replace the home screen** with an ad-free launcher: Tellyscope (Option A) does it, and
  CleanYourTV's own launcher is in its repo.

## After a firmware update

Updates can switch some of these apps back on. Run `apply` again: it only touches what is enabled.
