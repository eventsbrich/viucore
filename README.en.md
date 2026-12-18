<p align="right"><a href="README.md">Deutsch</a> · <b>English</b></p>

<p align="center">
  <img src="docs/bilder/banner-en.svg" alt="ViuCore – wall display for Home Assistant" width="100%">
</p>

<p align="center">
  <a href="https://www.paypal.me/DennisBrich"><img src="https://img.shields.io/badge/Donate_with_PayPal-ffc439?style=for-the-badge&logo=paypal&logoColor=111111&labelColor=ffc439" alt="Donate with PayPal"></a><br>
  <sub>ViuCore is free – if you like it, a donation makes me happy.</sub>
</p>

<p align="center">
  <b>Tablets on the wall that show what is going on at home</b> – energy, weather, devices, cameras –<br>
  and switch lights, blinds and more with a single tap. Runs in your home, no cloud.<br>
  <b>Free software (AGPL-3.0), free of charge, no subscription.</b>
</p>

<p align="center">
  <a href="#2-install"><b>Install</b></a> ·
  <a href="#3-the-setup-assistant"><b>Setup</b></a> ·
  <a href="#4-tablet-on-the-wall"><b>Tablet</b></a> ·
  <a href="#8-troubleshooting"><b>Help</b></a> ·
  <a href="#11-for-developers"><b>Developers</b></a> ·
  <a href="https://github.com/eventsbrich/viucore-install/issues"><b>Feedback</b></a>
</p>

> [!NOTE]
> **ViuCore is a beta version.** Features may still change and bugs are possible – please back up regularly (Administration → Backup) and [report problems or wishes here](https://github.com/eventsbrich/viucore-install/issues).
>
> The interface is currently being translated: the installer speaks English, the screenshots below still show the German interface.

---

## Features

<p align="center"><img src="docs/bilder/funktionen/en-demo-home.png" alt="Home page with clock, weather, lights, blinds, robot vacuum and bin day" width="100%"></p>

| | |
|---|---|
| ⚡ **Energy** | Animated energy flow with solar, home battery, grid and EV charger, daily totals and wallbox modes. With a second meter for a heat pump tariff you see how much heat pump power came from solar and how much from the grid. |
| 👆 **Tap any value** | History from 1 hour to 1 year with min, max, average, daily totals and a table. |
| 🌐 **Network (UniFi)** | Gateway, switches, access points and every device live – as a tree, rack, tiles or in 3D across your floors. Firewall and VLANs in six views. ViuCore only reads. |
| 🧩 **More than 50 widgets** | Lights, blinds, robot vacuum, mower, scenes, timers, gauges, cameras, weather, bin day, family calendar, photo frame and more. |

<table><tr><td width="50%"><img src="docs/bilder/funktionen/en-demo-energie.png" alt="Energy flow" width="100%"><br><sub>Energy flow with solar, battery, grid and EV charger</sub></td><td width="50%"><img src="docs/bilder/funktionen/en-demo-detail.png" alt="History" width="100%"><br><sub>Tap a value to open its history</sub></td></tr></table>
<table><tr><td width="50%"><img src="docs/bilder/funktionen/en-netz-etagen.png" alt="Network in 3D" width="100%"><br><sub>Your network in 3D across the floors (sample network)</sub></td><td width="50%"><img src="docs/bilder/funktionen/en-netz-firewall.png" alt="Firewall" width="100%"><br><sub>Firewall and VLANs (sample network)</sub></td></tr></table>
<table><tr><td width="50%"><img src="docs/bilder/funktionen/en-detail-server.png" alt="Server history" width="100%"><br><sub>Server and hardware history</sub></td><td width="50%"><img src="docs/bilder/funktionen/en-demo-grill.png" alt="Grill page" width="100%"><br><sub>Pages for anything, e.g. your grill</sub></td></tr></table>

<sub>All pictures show sample values.</sub>

---

## Contents

1. [What you need](#1-what-you-need)
2. [Install](#2-install)
3. [The setup assistant](#3-the-setup-assistant)
4. [Tablet on the wall](#4-tablet-on-the-wall)
5. [Phone app with widgets](#5-phone-app-with-widgets)
6. [Updates](#6-updates)
7. [Secure connection (HTTPS)](#7-secure-connection-https)
8. [Troubleshooting](#8-troubleshooting)
9. [Uninstall](#9-uninstall)
10. [License, feedback and support](#10-license-feedback-and-support)
11. [For developers](#11-for-developers)

---

## 1. What you need

ViuCore runs on a small computer in your home network – for example a Raspberry Pi. The tablets on the wall and your phone connect to it. **A running Home Assistant in the same network is required.**

### Computer for ViuCore

| | Minimum | Recommended |
|---|---|---|
| **Computer** | Raspberry Pi 4 with 2 GB RAM | Raspberry Pi 5 with 4 GB (8 GB if other services run on it) |
| **Storage** | microSD, 16 GB, class A2 · 2 GB free | SSD (USB or NVMe) · 8 GB free |
| **System** | 64-bit Linux: Raspberry Pi OS, Debian 12, Ubuntu 22.04+ | Raspberry Pi OS Lite (64-bit) |
| **Network** | Wi-Fi | Ethernet cable, fixed IP address in the router |
| **Power** | Original power supply | Original power supply (Pi 5: 27 W), ideally on a UPS |

> [!TIP]
> ViuCore itself needs only about **150 MB of RAM** and hardly any computing power. It runs happily next to ioBroker, Node-RED or other services on the same computer. A regular Linux PC (amd64) works just as well.

### Wall tablet and phone

| | Minimum | Recommended |
|---|---|---|
| **Wall tablet** | Android 7 or Fire OS 7, 2 GB RAM | Amazon Fire HD 10 (2021 or newer) or Android tablet with Android 11+, 3 GB RAM |
| **Phone** | Android 7 – pages, swiping, widgets | a current Android phone |
| **Administration** | PC, laptop or tablet with a current browser (Chrome, Edge, Firefox, Safari) | |

Tablets and phones must be in your **home network**, not in the guest Wi-Fi.

### What Home Assistant needs

ViuCore shows what Home Assistant knows. Most widgets therefore only need the integration you already use for your device. **Built-in** = directly in Home Assistant under *Settings → Devices & services*, **HACS** = via the community store, **Add-on** = Home Assistant add-on or separate service.

| Feature | Needs in Home Assistant | Source |
|---|---|---|
| Clock, text, countdown, guest Wi-Fi, web page, menu, family board, meal plan | nothing | – |
| Weather, forecast | a weather integration, e.g. Met.no (default), OpenWeatherMap | Built-in |
| Sun & moon, 3D house | Sun (`sun`, default) | Built-in |
| Lights, switches, scenes, covers, thermostats, fans, selects | the integration of your devices, e.g. Zigbee, Z-Wave, Shelly, Hue | Built-in or HACS |
| Robot vacuum, lawn mower | the manufacturer's integration, e.g. Ecovacs, Roborock, Landroid Cloud | Built-in or HACS |
| Timer | “Timer” helper | Built-in |
| Music / media | any media player, e.g. Sonos, Spotify, Cast | Built-in |
| Alexa | **Alexa Devices** or **Alexa Media Player** (also shows title, cover, alarms) | Built-in / HACS |
| Voice assistant | Home Assistant Assist; for Claude as the agent the **Anthropic** integration | Built-in |
| Start a flow | Node-RED or n8n | Add-on |
| Lock & gate, alarm panel, camera | the integration of the lock, alarm system or camera | Built-in or HACS |
| Energy flow, battery, gauge, history, value, value list | power and energy sensors, e.g. Huawei Solar, SMA, Fronius, Shelly, meter readers | Built-in or HACS |
| Electricity price | aWATTar (DE/AT) is built into ViuCore; otherwise Tibber, Nord Pool or EPEX Spot | – / Built-in / HACS |
| Vehicle | the manufacturer's integration, e.g. Tesla, FordPass, Kia/Hyundai | Built-in or HACS |
| Agenda, family calendar | calendars, e.g. Google Calendar, CalDAV, Local Calendar | Built-in |
| Waste collection | a collection calendar, e.g. **Waste Collection Schedule** or an ICS calendar | HACS / Built-in |
| Shopping list / tasks | a to-do list, e.g. Shopping list, Bring!, Todoist | Built-in |
| Windows & doors, room climate, notice | contact and climate sensors of your devices | Built-in or HACS |
| Who's home? | persons with the Home Assistant companion app | Built-in |
| Appliance status (washer etc.) | power metering, e.g. a smart plug | Built-in or HACS |
| Server hardware | System Monitor (HA host), Synology DSM, FRITZ!Box Tools or Glances | Built-in |
| Internet | Speedtest.net, FRITZ!Box Tools or UniFi Network | Built-in |
| Network diagram, switch ports, access points, firewall & VLANs | nothing – ViuCore reads directly with a UniFi API key | – |
| Photo frame | nothing – own photos, Immich, Synology Photos, Google Photos or OneDrive directly | – |

> [!TIP]
> ViuCore handles the rest: the setup assistant and the widget editor only offer matching entities.

---

## 2. Install

Log in to the computer (on a Raspberry Pi usually via SSH, e.g. `ssh pi@raspberrypi.local`) and enter these two commands:

```bash
curl -fsSLO https://raw.githubusercontent.com/eventsbrich/viucore-install/main/install.sh
bash install.sh --lang en
```

The script does everything by itself and only asks when it wants to install something:

| Step | What happens |
|---|---|
| **Check** | Linux, 64-bit (arm64 or amd64), `curl` available |
| **Docker** | If Docker is missing, it asks and installs it with the official script from get.docker.com |
| **Folder** | creates `~/viucore` with `compose.yaml` and `data/` |
| **Download** | downloads ViuCore and the update helper – takes a few minutes |
| **Start** | starts both and waits until ViuCore responds |

At the end you see the **address** for your browser and the **setup code**:

<p align="center"><img src="docs/bilder/01-installation.png" alt="Output of the install script with address and setup code" width="720"></p>

> [!IMPORTANT]
> **You need the setup code right in the first step.** It prevents anyone else in your network from creating the admin account before you. If you no longer see it: `docker logs viucore | grep -i code` or the file `~/viucore/data/einrichtungscode.txt`.

**More options**

```bash
bash install.sh --yes                 # no questions
bash install.sh --port 8090           # another port if 8080 is taken
bash install.sh --dir /opt/viucore    # another folder
bash install.sh --update              # update an existing installation
```

> [!NOTE]
> If Docker was just installed, `docker` may still report "permission denied" without `sudo`. Log out and back in once and run the script again.

---

## 3. The setup assistant

Open the address shown in your PC's browser, e.g. `http://192.168.1.20:8080`. The assistant guides you through six steps – every step can be changed later in the administration.

<table>
<tr>
<td width="50%" valign="top">

### Step 1 – Account

- Enter the **setup code** from the installation (case and hyphen don't matter)
- **User name** and **password** (at least 8 characters) – this is your admin login
- **Greeting**, e.g. "The Millers" – appears on the start pages

Then **create the account**.

</td>
<td width="50%" valign="top"><img src="docs/bilder/02-konto.png" alt="Step 1: create account"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Step 2 – Connect Home Assistant

ViuCore looks for Home Assistant at the usual addresses and suggests one. Otherwise enter it yourself – usually `http://homeassistant.local:8123` or `http://<IP-of-HA>:8123`.

**Sign in to Home Assistant** opens the regular Home Assistant login page. Sign in with a HA user – ViuCore gets its own access, which you can revoke any time in Home Assistant under *Profile → Security*. **No token needs to be copied.**

</td>
<td width="50%" valign="top"><img src="docs/bilder/03-home-assistant.png" alt="Step 2: connect Home Assistant"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Step 3 – Pages

ViuCore shows what it found in Home Assistant and builds a first **start page** with a living sky, clock, weather and switches.

From the **areas** in Home Assistant it can also create **a page for each room** – just tick the rooms you want and **create pages**.

</td>
<td width="50%" valign="top"><img src="docs/bilder/04-verbunden.png" alt="Step 3: create pages from rooms"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Step 4 – Look

- **Dark**, **light** or **automatic** (light during the day, dark in the evening)
- **Accent colour** for buttons and highlights

Can be changed any time under *Administration → Design*.

</td>
<td width="50%" valign="top"><img src="docs/bilder/05-aussehen.png" alt="Step 4: choose the look"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Step 5 – Tablet

Shows how to add a wall tablet – in detail in [section 4](#4-tablet-on-the-wall). You can also do this later, skipping is fine.

</td>
<td width="50%" valign="top"><img src="docs/bilder/06-tablet.png" alt="Step 5: tablet on the wall"></td>
</tr>
<tr>
<td width="50%" valign="top">

### Step 6 – Done

ViuCore is set up. Good next steps:

- **Design pages** – *Administration → Pages*, place widgets by dragging
- **Cloud backup** – *Administration → Backup* (Synology, OneDrive, Google Drive)
- **E-mail alerts** – *Administration → E-mail*, when a tablet goes offline
- **Family & photos** – family board, photo frame as screensaver

</td>
<td width="50%" valign="top"><img src="docs/bilder/07-fertig.png" alt="Step 6: done"></td>
</tr>
</table>

---

## 4. Tablet on the wall

1. **Get the app:** On the tablet, open `http://<viucore-address>:8080/app` in the browser and install the app **"ViuCore Display"** (Android and Fire tablets). Without the app it also works in the browser at `http://<viucore-address>:8080/d`.
2. **Read the code:** The app finds ViuCore in your home network by itself and shows a **4-digit code**.
3. **Pair:** On your PC, enter the code under **Administration → Tablets**, give the tablet a name and assign a page – done.

> [!TIP]
> **Fire tablets:** When installing for the first time, the tablet asks whether apps from unknown sources are allowed – allow it once for the browser. The app keeps the screen on, starts by itself after a reboot and charges the battery gently (e.g. 20–80 %) if the charger is plugged into a switchable socket.

---

## 5. Phone app with widgets

The **"ViuCore Display"** app also runs on phones. There it shows the **phone pages** (under *Administration → Pages* with the "Phone" filter), lets you **swipe** between pages and brings **Android widgets** for the home screen:

- **Switch** – one device, tap to switch
- **Value** – e.g. temperature, power or battery
- **Scene bar** – up to four buttons

Pair it like a tablet. Then long-press the home screen → *Widgets* → *ViuCore Display* and choose devices.

---

## 6. Updates

Under **Administration → Updates** ViuCore shows new versions with their changes, and you install them **with one click**. If a new version does not start properly, ViuCore automatically goes back to the previous one.

Alternatively on the computer:

```bash
bash install.sh --update
```

Your pages, settings and paired tablets are kept.

---

## 7. Secure connection (HTTPS)

Under **Administration → HTTPS** you switch on an encrypted connection in your home network (port **8443**). ViuCore creates its own certificate authority for this. The tablet app picks it up automatically; for PC browsers ViuCore shows how to install the certificate once.

---

## 8. Troubleshooting

| Problem | Solution |
|---|---|
| `Port 8080 is already in use` | `bash install.sh --port 8090`, then `http://<computer>:8090` |
| `docker: permission denied` | log out and back in once, or prefix with `sudo` |
| Setup code lost | `docker logs viucore \| grep -i code` or `~/viucore/data/einrichtungscode.txt` |
| "Create account" does not continue | password at least 8 characters, both entries identical; check the setup code |
| Home Assistant is not found | enter the address manually, e.g. `http://192.168.1.10:8123` – don't forget port `8123` |
| Tablet shows no code | Is the tablet in the same network as ViuCore (not the guest Wi-Fi)? Otherwise open `http://<computer>:8080/d` in the browser |
| ViuCore does not respond | check the log: `cd ~/viucore && docker compose logs viucore` |

Not listed? [Report a problem](https://github.com/eventsbrich/viucore-install/issues/new?title=%5BFehler%5D%20&labels=fehler) – or in ViuCore under *Administration → Feedback & wishes*.

---

## 9. Uninstall

```bash
cd ~/viucore && docker compose down
rm -rf ~/viucore          # also deletes all data and settings!
```

Best download a backup under *Administration → Backup* first.

---

## 10. License, feedback and support

- **License:** ViuCore is free software and free of charge – **GNU Affero General Public License v3.0 or later** (AGPL-3.0-or-later), see [LICENSE](LICENSE). No license key, no trial period, any number of tablets. If you distribute a modified version or offer it over a network, you must publish its source code as well. Third-party components: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Feedback & wishes:** in ViuCore under *Administration → Feedback & wishes* or directly [here on GitHub](https://github.com/eventsbrich/viucore-install/issues). Vote for wishes with 👍.
- **Found a security issue?** Please don't post it publicly – e-mail events@brich.me, details in [SECURITY.md](SECURITY.md).

---

## 11. For developers

Detailed guide (German) for operation and special cases: **[docs/INSTALLATION.md](docs/INSTALLATION.md)**

### Develop locally

```bash
git clone https://github.com/eventsbrich/viucore.git && cd viucore/apps/web
npm install
npm run dev        # http://localhost:5173
npm run check      # type check
```

### Build from source

```bash
docker compose -f compose.yaml -f compose.build.yaml up -d --build viucore
```

Without the assistant: set `VIUCORE_HA_URL` and `VIUCORE_HA_TOKEN` in `compose.yaml`. The token is only read from the environment and never stored.

### Structure

| Path | Contents |
|---|---|
| `apps/web/src/lib/server/` | SQLite storage, login, Home Assistant client (WebSocket, OAuth) |
| `apps/web/src/lib/widgets/` | Widget kit: components + `registry.ts` (settings per widget) |
| `apps/web/src/routes/setup` | Setup assistant |
| `apps/web/src/routes/p/[slug]` | Page view (fixed stage, fitted to the display) |
| `apps/web/src/routes/api/` | Live stream (SSE), service calls, weather forecast |
| `apps/android/` | Tablet and phone app "ViuCore Display" (Kotlin) |

Tech: SvelteKit, Svelte 5, Tailwind 4, `node:sqlite` (no native dependencies), Home Assistant via WebSocket with live updates via server-sent events.

### Contributing

Bugs and wishes are welcome as an [issue](https://github.com/eventsbrich/viucore-install/issues), changes as a pull request. Contributions are licensed under the same license (AGPL-3.0-or-later).

<p align="center"><sub>Copyright © 2026 Dennis Brich</sub></p>

