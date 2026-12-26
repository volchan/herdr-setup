# Today's calendar

[Français](calendar-day.fr.md)

Today's calendar shows the day's meetings at the top of the Herdr window: what is on now or next, with a small
timeline of the day. It gives a warning before each meeting with a small alert window, can open a summary of the day
each morning, and joins a video call in one click. Events come from macOS Calendar, from any iCal address
(Google Calendar, Outlook.com, iCloud…) or from classic Outlook on Windows, and can be mixed.

![The calendar bar with its day card open](images/calendar-day-card.png)

## Where to find it

- **The calendar bar**: an island at the top of the right column of the islands layout, above the timesheet and
  pull requests panels. This is the main entry point.
- **The day card**: hover over the bar. It drops down under the bar with the whole day.
- **Event details**: click an event in the day card, or click the bar when it shows an event.
- **Today's schedule**: a summary of the day, off by default. With **Today's schedule** on in the settings' Alerts, it
  opens the first time Herdr is in the foreground each day, from 05:00. `herdr-app do calendar-day.morning` opens it
  at any time.
- **Alerts**: small windows in the bottom-right corner of the Herdr window, where Herdr's notifications go.
- **Calendar settings**: the gear in the day card or in Today's schedule, or a click on the bar while it says
  **Set up the calendar**. The Volchan's Herd window also offers **Choose calendars** while no calendar is set up, and
  **Settings** on Today's calendar in **Mods** at any time (even when the calendar block is hidden).

## Requirements

Nothing to install. At least one source of events is needed:

| Source | Systems | What to set up |
|--------|---------|----------------|
| macOS Calendar | macOS | Allow Herdr to read the calendars when macOS asks (System Settings › Privacy & Security › Calendars). Every account added to the Calendar app (iCloud, Google, Exchange…) is included. |
| iCal address | macOS, Linux, Windows | The calendar's iCal address (see [Getting an iCal address](#getting-an-ical-address)). |
| Installed Outlook | Windows | Classic Outlook (the desktop app). The new Outlook does not share its calendar: use its published iCal address instead. |

The first source comes by itself on a Mac (macOS Calendar: macOS asks for access the first time Herdr reads it) and
on a PC with classic Outlook (Installed Outlook, nothing to set up). Elsewhere (Linux, a PC without classic Outlook)
there is none yet. Installed from Volchan's Herd, the mod opens its settings once at the end of the install when it
has nothing to show: on **Sources** with the iCal address field ready and the line "Google Calendar, Outlook,
iCloud: paste the calendar's iCal address. Closing without adding keeps the mod installed", or, when macOS refused
the access, with **Open privacy settings**. While macOS asks, Volchan's Herd's footer says "macOS asks for access
to Calendar". The settings' header then has a **Volchan's Herd** link back to the mods, as whenever they open from there. Closed without an answer,
the window doesn't come back: the bar says **Set up the calendar**.

Alert sounds play out of the box on macOS and Windows. On Linux they need `canberra-gtk-play` or `paplay`
(PulseAudio / PipeWire):

```sh
sudo apt install gnome-session-canberra   # canberra-gtk-play, Debian / Ubuntu
sudo apt install pulseaudio-utils         # or paplay
```

## Features

### The calendar bar

- **First line**: the meeting in progress with the time left (for example "Sprint review  left 18 min"), or the
  next meeting today with the time until it starts ("Client demo  in 1 h 30"). Times read "8 min", "1 h", "1 h 30".
  Within 10 minutes of a meeting, the time turns amber.
- With no meeting in progress or still to come: the all-day event's title (a day off, for example;
  with several, the first one and the count of the others, "Day off +1"), else **Workday over** once
  the work hours have ended, **No more meetings today** once the day's meetings are over, or **Nothing planned**; the next working-day meeting is on the
  right (for example "Thu 10:00").
- **Second line, the day's timeline**: a thin track over the work hours, 09:00 to 18:00 by default (wider when a meeting
  starts earlier or ends later), one block per meeting. Past meetings are grey; the meeting in focus is in the accent colour when it
  is in progress, amber when it starts within 10 minutes; a vertical line marks the current time. A day with an
  all-day event fills the track in green, under the meetings.
- The border lights up on hover. A click opens the details of the meeting shown.
- States:
  - **Reading…**: first load.
  - **Set up the calendar**: no source turned on. A click opens the settings.
  - **Calendar unavailable**: every source failed. A click opens the settings, where each source says why.
  - **Calendar access denied**: macOS refused access to Calendar (see [Troubleshooting](#troubleshooting)). In the
    day block it shows in the accent colour (not an error) with **Allow access**, which opens macOS's privacy
    settings on Calendars.
- Sources are read again every minute while the window is visible, and immediately when the settings change.

![Calendar bar states: in progress, starting soon, workday over, all-day event only](images/calendar-day-bar-states.png)

### The day card (hover over the bar)

- Header: **Today**, the date ("Mon, Dec 21"), the number of meetings already done ("2 done"), and a gear
  (**Calendar settings**).
- A larger timeline with hour marks (9 h, 13 h, 18 h with the default work hours).
- All-day events as green chips, followed by "all day".
- One row per meeting: start time, title and duration. Past meetings are dimmed and struck through; the meeting in
  progress is highlighted with the time left ("18 min left"). A click opens its details.
- With no meeting: **Nothing planned**.

### Event details

- Header: the title (full title in a tooltip when it is cut) and an **Esc** chip to close.
- **When**: "10:00 – 10:30  Mon, Dec 21", or "Mon, Dec 21 · all day".
- **Calendar**, **Location**, **Organiser**.
- **Attendees (N)** with their response: a green check for accepted, a red cross for declined, a question mark for
  tentative, a dash for no response. Up to 12 names, then "+ N more". Attendees and organiser come only from macOS Calendar (and Outlook
  for the organiser); iCal addresses do not publish them.
- **Notes**: the first 600 characters of the event's description.
- Footer: **Close**, and **Open the meeting** when a video link is found (Google Meet, Zoom, Microsoft Teams or
  Webex, searched for in the event's link, location and notes; otherwise the first web link).
- **Esc** or a click beside the window closes it.

![Event details with attendees and the Open the meeting button](images/calendar-day-details.png)

### Today's schedule (morning window)

- Only with **Today's schedule** on in the settings (off by default; kept on for a calendar whose schedule already
  showed before the setting existed). It then opens once a day, the first time the Herdr window is visible after
  05:00, once the calendar has been read without error. If another settings window is open, it waits for it to
  close. Adding the first calendar shows it again for the current day.
- Header: **Today's schedule**, the full date and a summary ("4 meetings · 3 h 45 in meetings", or "no
  meetings"), a gear (settings) and a close button.
- All-day events as chips.
- Up to 8 meetings: time and duration, title, and a line saying **Video call**, "Room 2, no video call" or
  **No video call**. The next meeting (or the one in progress) is highlighted: "Next · in 1 h 12 · video call" or
  "In progress · 20 min left". Rows with a video link have a **Join** button (the main button on the highlighted
  row).
- With no meeting today: **Nothing planned today**, then "Next meeting: Monday, December 22 at 10:00, Team check-in".
- Footer: **Open the calendar** (the Calendar app on macOS, Outlook on Windows, or the web calendar of the first
  Google, Outlook.com or iCloud address; hidden when there is none) and **Close**. **Esc** closes the window.

![Today's schedule with four meetings](images/calendar-day-morning.png)

### Meeting alerts

A small window in the bottom-right corner of the Herdr window. Only one shows at a time: a new alert replaces the
previous one.

| Alert | Text | Buttons | Stays |
|-------|------|---------|-------|
| **10 min before** | "Sprint review in 10 min", then time, end and place | close | 15 s, with a shrinking bar |
| **1 min before** | "Sprint review in 1 min" | **Join** when there is a video link | 15 s, with a shrinking bar |
| **At the start** | "Sprint review is starting", then "14:00 · 1 h 30 · video call" | **Join** and **Remind in 5 min** when there is a video link | until closed |
| **Overrun** | "Sprint review is running over", then "Planned to end at 11:00. Client demo started 4 min ago." | **Join the next one**, **Ignore** | until closed |

- **Remind in 5 min** shows the "is starting" alert again 5 minutes later.
- An overrun alert appears when a new meeting starts while the current one has not ended.
- Each alert plays a short system sound, unless sounds are turned off in Herdr's settings or in the calendar
  settings.
- The alert's colour says how urgent it is: accent for 10 min and the start, amber for 1 min, red for an overrun.

![The at-the-start alert (Join, Remind in 5 min) and the overrun alert (Join the next one, Ignore)](images/calendar-day-alert.png)

### Calendar settings

The **Calendar** window lists the sources, the work hours and the alerts. The line under the title gives a summary ("1 source · 3
calendars shown"). Every change is saved immediately and the line says "Applied, already active" for a few seconds.
Each setting is a row with its control on the right.

**Sources**

- One card per source, with a switch to turn it on or off, its name, and a status line: "3 calendars · 4 events
  today", **Reading…**, **turned off**, or what went wrong (in red).
- iCal sources show their address masked ("calendar.google.com/…"), a pencil (**Edit**) and a bin
  (**Remove the source**). Other sources have the bin only.
- Under each source that is on: one switch per calendar it holds, to show or hide that calendar (for example, to
  hide "Birthdays").
- Add buttons: **macOS Calendar** (macOS, when not added yet), **Google Calendar**, **iCal address**, and
  **Installed Outlook** (Windows; greyed out with an explanation when classic Outlook is missing).
- macOS access refused: **Open privacy settings** under the sources.
- The same meeting found in two sources (same title and start) is shown once. Cancelled events are skipped.

**Adding an iCal address**

1. Click **Google Calendar** or **iCal address**. A form opens (**New Google calendar** / **New iCal address**).
2. Type a **Name** (for example "Personal") and paste the **Address** (`https://…` or `webcal://…`).
3. Click **Test and add** (or press **Enter**). The form reads the calendar: "Reading the calendar…", then
   "Personal: 4 events today" and the source is saved. On failure the reason shows in red and nothing is saved.

To change an address, click the pencil: the form shows **Edit Personal** and "Current: calendar.google.com/… ·
leave empty to keep it". Click **Test and save**.

![The Google calendar form with its help text](images/calendar-day-settings-google.png)

**Work hours**

- **Start** and **End** (default 09:00 and 18:00, minutes allowed: "08:30", "9h30" and "9" are read too), on one row.
  They are saved as soon as both times are valid, or with **Enter**. There is no Apply button.
- The timeline spans these hours, and after the end the bar says **Workday over** instead of **No more meetings
  today**.
- Nothing is saved when a time can't be read ("Unreadable time: write it like 09:00 or 17:30") or when the end is
  not after the start ("The end must come after the start").

**Alerts**

- **Meeting alerts**: master switch ("a window at the bottom right before and at the start of each meeting").
- **10 min before**, **1 min before**, **At the start**, **Overrun** ("when the current meeting runs into the next
  one").
- **Sound**: "a short sound with each alert". Shows "turned off in Herdr's settings" when Herdr's sounds are off.
- **Today's schedule**: "opens each morning with the day's events". Off by default.

**Esc** or the × closes the window. There is no Close button.

![Calendar settings with a macOS source, a turned-off Google address and the alert switches](images/calendar-day-settings.png)

## Getting an iCal address

An iCal address is a private link to a calendar feed. Treat a secret address like a password: anyone with it can
read the calendar. The setup stores the addresses outside the mod folder, in
`~/.config/herdr-app/data/calendar-day.json` (readable by its owner only on macOS and Linux), and only ever shows
them masked, error messages included.

### Google Calendar

1. In the Calendar settings, click **Google Calendar**, then **Open Google Calendar** (it opens Google Calendar's
   settings in the browser).
2. On the left, under **Settings for my calendars**, pick the calendar.
3. Under **Integrate calendar**, copy **Secret address in iCal format**. If the calendar is public, **Public
   address in iCal format** works too.
4. Paste it in **Address** and click **Test and add**.

The address must look like `https://calendar.google.com/calendar/ical/…/basic.ics`. No secret address on a work
account means the administrator turned it off: ask them to enable it, or make the calendar public and use the public
address.

### Outlook.com or Outlook on the web (work account)

1. Open **Settings › Calendar › Shared calendars**.
2. Under **Publish a calendar**, pick the calendar and the level of detail, then click **Publish**.
3. Copy the **ICS** link.
4. In the Calendar settings, click **iCal address**, paste the link and click **Test and add**.

### iCloud

1. In the Calendar app (or on icloud.com), share the calendar and tick **Public Calendar**.
2. Copy the `webcal://` link.
3. Click **iCal address**, paste the link and click **Test and add**.

### Any other calendar

Any `https://` or `webcal://` address of an `.ics` file works the same way (up to 8 MB). Repeating events,
exceptions and time zones are handled.

## Settings

| Setting | Where | Default |
|---------|-------|---------|
| Sources | Calendar settings › Sources | macOS: macOS Calendar on. Linux and Windows: none |
| Calendars shown | switch under each source | all shown |
| Work hours | Calendar settings › Work hours | 09:00 to 18:00 |
| Meeting alerts | Calendar settings › Alerts | on |
| 10 min before, 1 min before, At the start, Overrun | Calendar settings › Alerts | all on |
| Sound | Calendar settings › Alerts | on (off when Herdr's sounds are off) |

Settings file: `~/.config/herdr-app/data/calendar-day.json`. Sources are read again every minute; an iCal address
is downloaded at most every 10 minutes.

## Troubleshooting

- **Set up the calendar**: no source is turned on. Click the bar and add one.
- **Calendar access denied** (macOS): Herdr was refused access to Calendar. **Allow access** (day block) or **Open
  privacy settings** (settings, under the sources) opens System Settings › Privacy & Security › Calendars: give Herdr
  full access, then wait a minute or reopen the settings.
- **Calendar unavailable**: every source failed. Open the settings: each source's status line says why.
- Messages while testing an address:
  - **Paste the calendar's iCal address**: the Address field is empty.
  - **The address must start with https:// or webcal://**: a web page link was pasted, not the feed.
  - **Not a Google Calendar iCal address**: in the Google form, copy "Secret address in iCal format" or "Public
    address in iCal format", not the calendar's web link or embed code.
  - **This calendar isn't public**: the public address was used on a private calendar. Tick "Make available to
    public" in Google Calendar, or use the secret address.
  - **Address refused by {host} (403)** or **{host} returned 404**: the link was revoked or mistyped. Copy it again.
  - **This isn't an iCal calendar**: the address returns a web page, not a calendar.
  - **Calendar too big: more than 8 MB**: use a smaller calendar, or a published view with less history.
  - **No response** / **Could not reach {host}** / **Can't be read**: network problem or server down. Try again later.
- **Classic Outlook not found** (Windows): only the classic Outlook app shares its calendar. With the new Outlook,
  publish the calendar and add its ICS link as an **iCal address**.
- **Outlook isn't responding** (Windows): Outlook is busy or showing a dialog. Bring it to the front, close the
  dialog and wait a minute.
- **No alert sound**: check Herdr's sound setting and the **Sound** switch. On Linux, install `canberra-gtk-play`
  or `paplay`.
- **Today's schedule did not open**: it opens only with **Today's schedule** on in the settings, once a day, after
  05:00, when the calendar was read without error. Run `herdr-app do calendar-day.morning` to open it again.
- **A meeting is missing**: check that its calendar's switch is on under its source. Attendees are only shown for
  macOS Calendar events.

<!-- IMAGES:
calendar-day-card.png: the calendar bar at the top of the right column with the day card open under it, at about 14:42: "AI workshop" in progress (left 48 min) in the bar, timeline with past blocks grey and current in accent; card header "Today · Mon, Dec 21 · 2 done", a green "Day off" all-day chip, four rows (Team check-in 10:00 and Sprint review 11:30 struck through, AI workshop highlighted "48 min left", Client demo 17:00). Demo data: `herdr-app do calendar-day.demo`, first step.
calendar-day-bar-states.png: four crops of the bar stacked: in progress (AI workshop left 48 min), soon in amber ("Client demo in 8 min"), "Workday over" (demo at 21:29) with the next meeting on the right, all-day only (green timeline). Demo steps 1 to 4 of `calendar-day.demo`.
calendar-day-details.png: event details window for "Sprint review": When, Calendar "Work", Location, Organiser, Attendees (4) with accepted / declined / tentative marks, Notes with a Meet link, footer Close + Open the meeting. Fictive names only (Alex Martin, Sam Lee…).
calendar-day-morning.png: Today's schedule window (`herdr-app do calendar-day.morning-demo`): "Monday, December 21 · 4 meetings · 3 h 45 in meetings", two all-day chips, four rows, the Team check-in row highlighted "Next · in 1 h 12 · video call" with a primary Join button, footer Open the calendar / Close.
calendar-day-alert.png: two alerts side by side: "Client demo is starting" (45 min, video call; Join and Remind in 5 min) and the red overrun alert "Sprint review is running over" (Join the next one, Ignore).
calendar-day-settings.png: Calendar settings window: subtitle "2 sources · 2 calendars shown", a macOS Calendar card (3 calendars, Acme and Releases on, Holidays off) and a turned-off Google iCal card "Acme team" with masked address, pencil and bin; switches on the right; add buttons row; Work hours row (09:00 – 18:00 on the right, no Apply); Alerts section with the four alert kinds indented under Meeting alerts, Sound off at the bottom (the Today's schedule switch follows, below the fold); footer Esc to close only. 640 × 720, the body scrolls.
calendar-day-settings-google.png: same window with the "New Google calendar" form open: Open Google Calendar button and help text, Name "Personal", Address filled with a fake masked Google address, status line "Personal: 4 events today" in green, buttons Cancel / Test and add.
-->
