# Machine stats

[Français](stats-panel.fr.md)

Machine stats shows live CPU, memory and disk usage of the machine the active space runs on (this computer or a
remote one) as three small meters at the top of the window. Hovering over it shows a detailed card: temperature, fans, GPU,
network, battery and the busiest processes, with a 5-minute CPU curve. When the tools that read temperatures and
fans are missing, it offers to install them.

![The Machine stats bar with its hover card](images/stats-panel-card.png)

## Where to find it

- **The stats bar**: an island at the top of the left column of the islands layout, above the Files island.
- **The hover card**: hover over the bar; the card drops down under it.
- **Shown metrics**: the gear in the hover card's header, or **Volchan's Herd › Mods › Mod settings › Machine stats**
  (it opens on the active space's machine).
- **Install the sensors**: opens by itself once a day when a sensor tool is missing on the machine. It also opens
  from the **Install** buttons in Shown metrics and from **Install sensors** in the Volchan's Herd window.

The bar follows the active space: switch to a space on another machine and it reads that machine immediately.

## Requirements

Nothing is required: CPU, memory, disk, network, battery and processes are read with the system's own tools on
macOS, Linux and Windows, locally or on a remote machine.

Temperatures, fans and some GPU details need extra tools:

| System | Tool | What it adds | Install |
|--------|------|--------------|---------|
| macOS (Apple Silicon) | macmon | CPU and GPU temperature, GPU usage, power. No sudo | `brew install macmon` |
| macOS | iSMC | fans, temperatures (the CPU temperature on Intel Macs), battery details. No sudo | `brew tap dkorunic/tap && brew trust --formula dkorunic/tap/ismc && brew install --formula dkorunic/tap/ismc` |
| Linux | lm-sensors | CPU temperature and fans | `sudo apt install -y lm-sensors && sudo sensors-detect --auto` (`dnf install lm_sensors` / `pacman -S lm_sensors` elsewhere) |
| Windows (x64) | LibreHardwareMonitor | temperatures and fans; must run as administrator | `winget install LibreHardwareMonitor.LibreHardwareMonitor` (then start it as administrator) |
| Linux, Windows | NVIDIA driver (`nvidia-smi`) | GPU usage, video memory and temperature | comes with the driver |

On macOS the tools come from Homebrew: install it from [brew.sh](https://brew.sh) first. The **Install the
sensors** window runs these commands (see below).

Only what can work on the machine is offered. The bar reads the machine's architecture and whether it is a virtual
machine or a container once, then:

- Intel Mac: no macmon (Apple Silicon only); iSMC reads the CPU temperature and the fans.
- Virtual machine, VPS or container (`systemd-detect-virt`, the CPU's hypervisor flag, `/.dockerenv`,
  `/run/.containerenv`, a virtual machine model on Windows): no hardware sensor to read, so nothing is offered;
  temperature and fans say "virtual machine: no hardware sensors" (or "container: …").
- ARM Linux board (Raspberry Pi…): the temperature comes from the system's thermal zones; lm-sensors is not offered.
- Linux without a package manager (a NAS's firmware): no command, the card says lm-sensors can't be installed there.
- Windows on ARM: no LibreHardwareMonitor build, so it is not offered.

## Features

### The stats bar

- Up to three meters, each an icon, a thin bar and a percentage: **CPU** (green), **Memory** (accent),
  **Disk** (the system disk). A metric turned off in the settings disappears from the bar.
- Colours warn: amber from 80%, red from 95% (the value turns red too).
- A server icon on the left means the active space is on a remote machine.
- While the first reading comes in, the meters are dimmed with a light sweeping across them.
- The border lights up on hover.
- It reads every 2 seconds by default (1 to 5 s, see [Settings](#settings)) and pauses while the Herdr window is
  hidden.

### The hover card

- **Header**: a server icon (remote machines), the machine's name (**This machine** for this computer), its system ("mac ·
  macOS 15.2", "Ubuntu 24.04"), uptime ("up 2 d 9 h") and a gear (**Shown metrics**).
- **CPU**: number of cores and load ("12 cores · load 2.29"), CPU temperature ("52 °C", amber from 80 °C, red from
  95 °C), fan speed in RPM, the percentage, and a curve of the last 5 minutes.
- **GPU**: name ("unified memory" on Apple chips; video memory "3.1 / 12 GB" and temperature on NVIDIA), usage and a
  bar.
- **Memory**: "21.8 / 32 GB", swap ("swap 1.6 GB") and a bar.
- **Disk**: "706 / 994 GB", "288 GB free" and a bar. A machine with several disks gets one line per disk, named
  after it ("C:", "D:" on Windows, the volume name on macOS, the mount point on Linux), the system disk first.
  Read: Windows' fixed drives, the Mac's data volume and the drives under /Volumes (no disk images or backups), the
  Linux block devices (no boot partition, snaps or virtual file systems).
- **Network**: connection type (Wi-Fi, Ethernet or interface name), the local IP in an accent chip (click it to copy
  it), download and upload rates with a curve, and a line with the public IP and the ping time when those metrics
  are on ("Public IP 203.0.113.7 · ping 17 ms").
- **Battery**: "on battery · 7 h 32 · 246 cycles", "charging" or "on power", and the level.
- **Processes**: the top 3 by CPU, with their CPU percentage and memory.
- On a narrow column the card switches to a compact form ("of 32 GB", "7 h 32 left", and only the free space for each disk when there are several).
- Numbers follow the language (decimal comma in French).

![Hover card: full and compact on a Mac, a Linux server above the thresholds, a Windows PC, and a machine that does not answer](images/stats-panel-cards.png)

### Shown metrics

The window applies to the active space's machine (also when opened from Volchan's Herd); each machine keeps its own
choices. The line under the title counts the metrics on ("8 of 12 metrics on"), then says "Applied, already active" for
a few seconds after a change. Every change is saved immediately.

- **Metrics**: twelve rows in two columns, each with its switch on the right:

  | Metric | Detail |
  |--------|--------|
  | **CPU** | %, cores, load, curve |
  | **CPU temperature** | read by macmon, iSMC, lm-sensors or the system |
  | **Fans** | read by the same tools |
  | **Memory** | used / total |
  | **Swap** | next to the memory |
  | **Disk** | per disk: used / total, free |
  | **Network** | throughput, interface, local IP |
  | **Public IP** | calls api.ipify.org (at most every 10 minutes) |
  | **Latency** | ping to 1.1.1.1 |
  | **GPU** | usage, name |
  | **Battery** | level, time left, cycles |
  | **Processes** | top 3 by CPU |

- A metric the machine cannot provide is greyed out, with the reason: "no GPU found", "no battery", "no sensor", "no
  readable fan", "speed not measured by the board", "LibreHardwareMonitor isn't running", "virtual machine: no
  hardware sensors", "container: no hardware sensors", "no LibreHardwareMonitor for Windows on ARM", "no package
  manager to install lm-sensors".
- On the right of the title: the machine, its system, its architecture and "VM" or "container" when it is one
  ("vps-ubuntu · Ubuntu 24.04 · x86_64 · VM").
- A metric whose tool is missing says so in amber ("needs macmon", "needs iSMC", "needs lm-sensors", "needs
  LibreHardwareMonitor") with an **Install** button (then **Installing…**, **Installed** or **Retry**).
- Linux with lm-sensors installed but no sensor found: **Detect** runs the sensor detection again
  (**Detecting…**).
- **Reading** › **Reading frequency**: 1 s, 2 s, 3 s, 4 s or 5 s, with "one reading takes 0.4 s on this machine". Shorter
  intervals mean finer curves and a busier machine.
- **Output**: the install console (see below) while a tool installs from this window.
- Footer: **Esc to close** and **Turn all back on** (every metric except Public IP). There is no Close button.

![Shown metrics for a Linux virtual server: temperature and fans greyed out, no hardware sensors](images/stats-panel-settings.png)

### Install the sensors

Opens by itself at most once a day per machine while a sensor tool is missing and can be installed. The line under
the title gives the status ("2 tools missing", "installing", "everything is installed", "nothing to install",
"Homebrew required", "1 failed"); the machine, its system and its architecture ("VM" or "container" when it is one)
are on the right of the title.

- **Tools**: one card per tool with what it brings, the command it runs, a flag when it needs **sudo** or **admin**,
  and a state chip: **Installed**, **Missing**, **Running**, **Failed**, **Required** (Homebrew), **Provided by the
  driver** (NVIDIA), **Not supported** (the tool can't work on this machine, with the reason), **Waiting**.
- Virtual machine or container: a single **Virtual machine** (or **Container**) card, "No hardware sensors to read
  here: no tool to install", and no install button.
- macOS without Homebrew: a **Homebrew** card says it is needed and links to brew.sh; the main button becomes
  **Open brew.sh**. Herdr does not install Homebrew itself; the window comes back at the next launch.
- A note per system under the cards. Linux: the terminal opens on the machine and sudo asks for the password; on a
  virtual server, sensors are often missing even after the install. Windows: after the install, start
  LibreHardwareMonitor as administrator and leave it running.
- Buttons: **Don't ask again** (the window never opens by itself again for this machine) and **Install** (main).
  During the install: **Installing…**. **Esc** or the × closes the window: it comes back the next day.
- **Output**, the install console, shows under the tools: one tab per tool with its state, the number of lines, **Copy**
  (then **Copied**), and the coloured output, which follows the end unless scrolled up. A result line closes each
  run ("macmon installed", "iSMC failed (code 1)").
  - Linux: when sudo asks for a password, a banner "sudo asks for the password of devbox" shows a masked
    **Password** field and **Send**. The password goes straight to the install's terminal and is never shown or kept.
    Wrong password: "Password refused, enter it again". The sensor detection's questions are answered
    automatically, and the drivers it finds are loaded now and at every boot
    (`/etc/modules-load.d/herdr-sensors.conf`).
  - Windows: "Windows is waiting for approval: accept the administrator request on the screen of devbox."
- Installs run in background Herdr terminals, all tools at once. The window can be closed: the install continues and
  the bar picks up the new sensors when it ends.
- A failed card says "The install failed (code N). The details are in the output below." or "The terminal closed
  before the install finished.", with **Retry**.

![Install the sensors on a Mac: one tool running, one failed with Retry](images/stats-panel-sensors.png)

## Settings

| Setting | Where | Default |
|---------|-------|---------|
| Metrics shown | Shown metrics, per machine | all on except **Public IP** |
| Reading frequency | Shown metrics, per machine | 2 s |
| Sensor window | **Don't ask again** in Install the sensors | opens once a day while a tool is missing |

Settings are kept in Herdr's shared state (`~/.config/herdr-app/shared.json`, keys `stats.metrics` and
`stats.sensors`).

## Troubleshooting

- **The machine isn't responding** (card) and **no answer** (amber, in the header): two consecutive readings failed.
  The card says "Last reading 2 min ago. Trying again every 4 s." (or "No reading yet"). Check that the remote
  machine is connected in Herdr and, for a DevPod workspace, that it is running.
- **No temperature or fan**: the sensor tool is missing (install it from Shown metrics), or the machine has no
  readable sensor (virtual machines and containers never have one: they say so instead of offering an install). On Windows, LibreHardwareMonitor must be running
  as administrator.
- **"needs lm-sensors" after the install** (Linux): click **Detect**, or run `sudo sensors-detect --auto` on the
  machine.
- **Install failed**: open the tool's console tab and read the output; **Copy** puts it on the clipboard.
  Fix the cause (network, package manager lock, password) and click **Retry**.
- **The sensor window keeps opening**: close it with **Esc** (it comes back once a day) or click **Don't ask again**. With Homebrew missing on
  macOS, it comes back at each launch until Homebrew is installed.
- **Public IP missing**: the metric is off by default; turn **Public IP** on. It needs `curl` and access to
  api.ipify.org.

<!-- IMAGES:
stats-panel-card.png: the stats bar at the top of the left column (CPU 28 %, memory 68 %, disk 71 %) with the full hover card open under it, Mac demo sample: header "This machine · mac · macOS 15.2 · up 2 d 9 h", CPU row with 52 °C, fan 1,850 and the 5-min curve, GPU "Apple M3 Pro · unified memory", Memory 21.8 / 32 GB with swap, one line per disk ("Macintosh HD · 288 GB free · 706 / 994 GB", "Photos SSD · 1160 GB free · 840 / 2000 GB"), Network Wi-Fi with the local IP 192.168.1.24 in an accent chip with its copy icon and "Public IP 203.0.113.7 · ping 17 ms", Battery 78 %, Processes with all three rows (Google Chrome Helper, claude, WindowServer): the card grows with its content, no height cap. From `herdr-app do stats-panel.demo`, card held open (demo only; hovering the bar shows the same card).
stats-panel-cards.png: the whole 1680 × 620 px dialog of `herdr-app do stats-panel.demo-cards`, each card under its bar, none cut at the bottom: Mac full (disks Macintosh HD and Photos SSD, all 3 processes), Mac compact (240 px, only the free size per disk, all 3 processes), vps-ubuntu (CPU 84 % amber, RAM 96 % red, server icon, one Disk line), pc-windows (RTX 4070, disks C: and D:), projet.devpod "The machine isn't responding".
stats-panel-settings.png: Shown metrics window for vps-ubuntu (`herdr-app do stats-panel.demo-settings`, second state), subtitle "vps-ubuntu · Ubuntu 24.04 · x86_64 · VM · …": "virtual machine: no hardware sensors" greyed out on CPU temperature and Fans, "no GPU found", "no battery" greyed out, Disk "per disk: used / total, free", Public IP on, Reading frequency on 2 s. 760 wide: header "Shown metrics" / "8 of 12 metrics on" with the machine on the right, Metrics (two card lists, switches on the right), Reading, footer Esc + Turn all back on.
stats-panel-sensors.png: Install the sensors window on a Mac with Homebrew, subtitle "mac · macOS 15.2 · arm64 · …": macmon and iSMC cards (macmon Running, iSMC Failed code 1 with Retry) and no console (it is not open in the image). 640 wide: header "Install the sensors" / "Installing" in amber, Tools section, footer Esc + busy Installing… (no Later, no Close).
-->
