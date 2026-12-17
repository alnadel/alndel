# TCL Google TV debloat

Turns off TCL's tracking (Samba TV viewing ACR, TCL analytics and log upload), its ad and promo
pushers, the silent partner-app installer, retail-demo apps and preloaded junk. Uses
[CleanYourTV](https://github.com/Gathin23/cleanyourtv) (MIT), the most widely used project for this:
[`debloat.txt`](debloat.txt) keeps the packages that most of its 38 TCL Google TV lists disable with
nothing reported broken.

There are two lists:

- [`debloat.txt`](debloat.txt), the default: junk, ads and tracking only.
- [`ultralite.txt`](ultralite.txt): speed first. It also turns off voice search, casting to the TV
  (Chromecast, AirPlay, Miracast), the ambient screensaver, the hearing-aid service, the TCL account and
  TCL's channels. See [Faster still](#faster-still). Used on a real TCL G10 (Android 14) in December 2026.

With either list:

- Apps are **disabled, not uninstalled**. `restore` undoes it, and a factory reset undoes it too.
- The default list **keeps the stock Google TV home screen**, HDMI inputs, Live TV, the remote, the
  quick-settings panel, Chromecast, voice search, Play Store and firmware updates.
- TCL's main analytics app, `com.tcl.ttvs`, is left on because on many sets it also installs firmware
  updates. The Optional section of `debloat.txt` says how to check yours.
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

   Add a list's name to use it instead: `./debloat.sh apply 192.168.100.5:<port> ultralite.txt`.

5. The TV switches Wireless debugging off when it restarts. To reconnect, turn it on again (the port
   changes), or with USB debugging on use `adb connect 192.168.100.5:5555`.
6. Turn **Wireless debugging** and **USB debugging** off when you are done. Neither goes off by itself for
   good: USB debugging stays on through restarts.

On Windows, use `powershell -ExecutionPolicy Bypass -File .\debloat.ps1` in place of `./debloat.sh`.

To keep an app, put `#` in front of its line in `debloat.txt`. The **Optional** section at the end lists
more you can turn off (YouTube Music, Ambient-mode screensaver, AirPlay, USB player...): remove the `#`.

## Undo

```
./debloat.sh restore 192.168.100.5:<port>                       # everything every run disabled
./debloat.sh restore 192.168.100.5:<port> backups/<time>        # just one run
```

Each run saves the TV's package lists to `backups/<time>/` first (not committed to git).

## Faster still

After `ultralite.txt`, these settings help too (`adb -s <tv> shell settings put ...`):

| Setting | Faster | Undo |
|---|---|---|
| `global window_animation_scale` | `0` | `1` |
| `global transition_animation_scale` | `0` | `1` |
| `global animator_duration_scale` | `0` | `1` |
| `global wifi_scan_always_enabled` | `0` | `1` |
| `secure screensaver_components` | `com.android.dreams.basic/.Colors` | `com.google.android.apps.tv.dreamx/.service.Backdrop` |

The last one is needed because the list turns the ambient screensaver off.

Removing games and apps nobody opens (Settings > Apps) frees storage, which a nearly full TV needs to stay
quick.

## The ads on the Google TV home screen itself

The big sponsored banner and "for you" rows come from the Google TV home app, which this list keeps so
nothing can leave the TV without a home screen. Two ways to get rid of them:

- **Apps only mode**: Settings > Accounts & Sign-In > your Google account > Apps only mode. No
  recommendations or ads on the home screen, but no Google Assistant and no Play Store browsing.
- **Replace the home screen** with an ad-free launcher: Tellyscope (Option A) does it, and
  CleanYourTV's own launcher is in its repo. It is also the biggest single saving on the G10: Google's
  home used 177 MB and the launcher 67 MB.

If you replace it by hand, install the new one and check that it opens first. Then, one at a time:

```
adb -s <tv> shell pm disable-user --user 0 com.google.android.tungsten.setupwraith
adb -s <tv> shell pm disable-user --user 0 com.google.android.apps.tv.launcherx
```

The scripts refuse these two on purpose, so `restore` does not cover them. To go back:

```
adb -s <tv> shell pm enable --user 0 com.google.android.apps.tv.launcherx
adb -s <tv> shell pm enable --user 0 com.google.android.tungsten.setupwraith
```

- Check your build first (Settings > System > About). CleanYourTV has a report of a US TCL on
  `UTT2.250416.001 AU12` that would not start up again with Google's home off. The G10 here is `AU02`.
- Google TV kids profiles and their limits stop working: they belong to Google's home.
- With CleanYourTV's launcher, the remote's settings, YouTube and Prime Video buttons only worked inside
  other apps once its **Home button** accessibility service was on. The cost: a held volume button then
  moves one step per press. With `volume_pauses_filter` on in the launcher's `config.xml`, only the first
  press does, and the next one ramps as usual.

## After an update

Firmware and app updates can switch some of these apps back on. Run `apply` again: it only touches what is
enabled.
