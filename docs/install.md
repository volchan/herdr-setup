# Install

[Français](install.fr.md)

Every step of the install, for the [main README](../README.md#install)'s two commands.

## 1. Requirements

Only git. The repository is public: cloning it and updating need no GitHub account. The installer adds the
rest (Python, Herdr, the font).

## 2. Clone and run the installer

**macOS / Linux**

```sh
git clone https://github.com/volchan/volchan-herd.git ~/herdr-setup
~/herdr-setup/install.sh
```

**Windows** (PowerShell)

```powershell
git clone https://github.com/volchan/volchan-herd.git $HOME\herdr-setup; powershell -ExecutionPolicy Bypass -File $HOME\herdr-setup\install.ps1
```

No git on Windows? Run `winget install Git.Git`, then open a new PowerShell window. On a PC that runs an SSH server,
Windows asks once for permission during the install: it adds the core guard (step 6 below).

Keep the clone where it is: updates go through it.

## 3. Pick the language

The first step asks **Langue / Language**: choose with the arrow keys, then press Enter (the system language is preselected:
French on a system in French, English otherwise).
It sets the language of the installer and of every mod in the setup, and is kept for updates.
`--lang en` or `--lang fr` skips the question.

## 4. What the installer does

1. Installs what is missing: Herdr and herdr-core (official scripts from herdr.dev), git and Python 3
   (on Windows, Git for Windows also brings `sh` and `bash`). It needs Python 3.9 or later and Herdr 0.1.21 or later
   (`min_herdr` in `setup/mods.json`); with an older Herdr it stops and says to update it.
2. Backs up the current Herdr folder (see [Backups](../README.md#backups-and-personal-files)). The first install replaces
   `settings.json` and `keys.json` with the setup's and says so; the previous ones stay in that backup.
3. Downloads the external mods from their original repositories, one line per mod
   (`Downloading islands-agents from github.com/…`), and applies the setup's changes to them.
4. Copies the base of the setup, installs the JetBrainsMono Nerd Font and switches Herdr to the islands layout.
5. Applies the coding agents it finds (Claude Code, Codex, Copilot, Cursor, Gemini, OpenCode, Pi), Claude Code as
   the main one when it is there; Volchan's Herd › Agents changes them.
6. Windows, on a PC that runs an SSH server (OpenSSH, service `sshd`): adds the core guard, with one Windows
   permission prompt (UAC). After a reboot, Herdr on another machine can reconnect over SSH before anyone logs in and
   start Herdr's core there, elevated and outside the desktop session; the desktop Herdr then cannot reach it ("cannot
   access its pipe"). At each logon the Task Scheduler task **Herdr core guard** (elevated) stops a core that runs outside the
   desktop session, then, when no core runs in the desktop session, runs **Herdr core start** (unelevated,
   `bin/herdr-core-guard.ps1 -Start`), which starts it there: sessions can be resumed right after logon, without opening
   Herdr first. The elevated task
   runs only Windows' own programs with a command written at install: nothing in the Herdr folder, which the account
   can change, runs elevated. One line in `%LOCALAPPDATA%\herdr-core\guard.log` each time it starts the core.
   Updates ask nothing once the tasks are there (tasks from an older version are replaced once, with one prompt). Permission refused: the install goes on without the guard (see
   [Troubleshooting](../README.md#troubleshooting)).

It needs a network connection. Offline, it stops before changing anything.

It ends with a recap (`ok` for what is in place, `!` for the files it replaced), then three lines: the installed
version, the next step (open Herdr: the Volchan's Herd window opens there once, to choose the mods) and the way back
(Volchan's Herd › General › Uninstall). When a step needs a person (a password, a system window), it says which one in
a sentence, then the command to run again.

## Same mods as another machine

On a second machine, the installer can take the optional mods of a machine that already has the setup, and its
language. Copy that machine's `setup.json` (in its Herdr folder), then give it to the installer:

```sh
scp build-box:.config/herdr-app/setup.json ~/build-box.json
~/herdr-setup/install.sh --like ~/build-box.json
```

Named after the machine, the copy gives the first line: `Same selection as build-box: …`. It then installs those mods, leaving out the ones this system can't run
(DevPod and Timesheet on macOS only). The agents are this machine's own, found here. The other mods are still offered in
Volchan's Herd. A machine whose setup is older than this option is read too, from the mods it decided on.
Without a copy, the welcome of Volchan's Herd offers the same choice for a machine Herdr already knows.

## Install with an agent

Give this repository to a coding agent (such as Claude Code) and ask it to "install this setup". It follows
[INSTALL.md](../INSTALL.md), which runs without interactive questions and only asks for what the agent cannot do itself.
