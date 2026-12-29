# Installing the Flatnotes desktop app

Download the installer for your system from the latest release. The installers
are not signed with a paid certificate yet, so Windows and macOS ask you to
approve the app once. This is expected.

## macOS

Pick the file for your Mac: `aarch64` for Apple Silicon (M1 and later), `x64`
for Intel. Apple menu > About This Mac shows which one you have.

**Apple Silicon installers are paused for now.** GitHub's build machines for
Apple Silicon were unavailable for days, so recent releases only have the `x64`
file. The last `aarch64` installer is in release `desktop-v1.22.0`. On an Apple
Silicon Mac the `x64` installer should also work, because macOS runs Intel apps
through Rosetta 2 (it asks to install Rosetta the first time; we have not tested
this ourselves). The Docker edition in a browser is the other option.

1. Open the `.dmg` and drag Flatnotes into Applications.
2. Open Flatnotes from Applications. macOS says it cannot verify the app.
   Click **Done** (not Move to Bin).
3. Open System Settings > Privacy & Security, scroll to Security, and click
   **Open Anyway** next to "Flatnotes was blocked". Enter your password and
   click Open.

You only do this once. If macOS says the app is "damaged" instead, run this in
Terminal and open the app again:

    xattr -dr com.apple.quarantine /Applications/Flatnotes.app

## Windows

Run the installer. If "Windows protected your PC" appears, click **More info**,
then **Run anyway**. The app installs for your user only and needs no
administrator rights.

## Linux

- Debian and Ubuntu: `sudo apt install ./Flatnotes_*.deb`
- AppImage: `chmod +x Flatnotes_*.AppImage`, then run it. It needs FUSE 2
  (`libfuse2`, or `libfuse2t64` on Ubuntu 24.04).

## Check your download

Each release has a `SHA256SUMS.txt`. Put it next to the downloads and run
`sha256sum -c --ignore-missing SHA256SUMS.txt` (Linux), or
`shasum -a 256 -c --ignore-missing SHA256SUMS.txt` (macOS). On Windows,
`Get-FileHash <file>` in PowerShell prints the value to compare.

## Your notes

The app asks for a notes folder on first start. Your notes stay plain markdown
files in that folder; nothing is uploaded anywhere.
