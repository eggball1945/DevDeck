<div align="center">

# ⚡ DevDeck

**Control your entire local development stack right from the GNOME Top Bar.**

[![Version](https://img.shields.io/badge/version-v1.0.0-blue?style=flat-square)](https://github.com/)
[![GNOME Shell](https://img.shields.io/badge/GNOME%20Shell-45%20%7C%2046%20%7C%2047-4A86CF?style=flat-square&logo=gnome&logoColor=white)](https://extensions.gnome.org/)
[![GTK4 / Libadwaita](https://img.shields.io/badge/Preferences-GTK4%20%2F%20Libadwaita-3584E4?style=flat-square)](https://gnome.pages.gitlab.gnome.org/libadwaita/)
[![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)](#license)

*Start, **Pause**, and Stop Apache, Nginx, MySQL, MariaDB, PostgreSQL, Docker, Redis, MongoDB, Docker containers, or any custom dev server — with live monochrome top bar icons and instant Left / Center / Right positioning.*

</div>

---

## ✨ Features

- **Live Monochrome Top Bar Icons & Smart Fallbacks**
  Displays crisp, minimal white symbolic icons in the GNOME top bar for every development service currently **running** or **paused** — zero clutter, no colored pill backgrounds. For software without a built-in logo, DevDeck supports **auto 2-letter monogram badges** (e.g. `OL` for Ollama, `CA` for Caddy), **custom `.svg`/`.png` files**, and **system theme icon names**.
- **True Start, Pause & Stop Controls**
  - **Systemd Services (System & User):** Uses native `systemctl start`, `systemctl freeze` / `thaw` (cgroup v2 true pause without killing processes or dropping memory), and `systemctl stop`.
  - **Docker Containers:** Native `docker start`, `docker pause` / `unpause`, and `docker stop`.
  - **Custom Dev Commands:** Run any local tool (XAMPP/LAMPP, Laravel `artisan serve`, Vite, Node, Python, Ollama) with automatic process detection and `SIGSTOP` / `SIGCONT` pause support.
- **One-Click Bulk Actions**
  **Start All**, **Pause All**, and **Stop All** batch all system units into a single `pkexec` prompt so you only authenticate once.
- **Instant Top Bar Repositioning (`Left` / `Center` / `Right`)**
  Move DevDeck between the **Left**, **Center**, or **Right** top bar sections (and fine-tune its exact index) directly from the dropdown or Preferences window — live, without restarting GNOME Shell or disturbing other panel extensions.
- **Auto-Detect Local Dev Stack**
  Built-in scanner discovers installed systemd dev services and existing Docker containers in one click.
- **Native GTK4 / Libadwaita Preferences**
  Clean two-tab Settings UI for panel positioning, top bar display modes (*Icons Only*, *Icons + Count*, *Icons + Names*), refresh interval, optional compact CPU/RAM footer, and full CRUD service management.

---

## 🧩 Built-in Icons & Supported Services

DevDeck ships with **13 custom symbolic SVG icons** that blend seamlessly into GNOME Shell:

| Software | Default Unit / Target | Icon |
| --- | --- | --- |
| **Apache** | `apache2.service` / `httpd.service` | `apache-symbolic.svg` |
| **Nginx** | `nginx.service` | `nginx-symbolic.svg` |
| **MySQL** | `mysql.service` / `mysqld.service` | `mysql-symbolic.svg` |
| **MariaDB** | `mariadb.service` | `mariadb-symbolic.svg` |
| **PostgreSQL** | `postgresql.service` | `postgresql-symbolic.svg` |
| **Docker** | `docker.service` (+ `docker.socket` on stop) | `docker-symbolic.svg` |
| **Redis** | `redis-server.service` | `redis-symbolic.svg` |
| **MongoDB** | `mongod.service` | `mongodb-symbolic.svg` |
| **PHP-FPM** | `php*-fpm.service` | `php-symbolic.svg` |
| **Node.js** | Custom command / Docker container | `nodejs-symbolic.svg` |
| **Python** | Custom command / Docker container | `python-symbolic.svg` |
| **SSH Server** | `ssh.service` | `ssh-symbolic.svg` |
| **Generic Server** | Fallback icon | `server-generic-symbolic.svg` |
| **Auto Initials** | Any software without a logo (Ollama → `OL`, Caddy → `CA`, Mailpit → `MP`) | Monochrome 2-letter badge |
| **Custom File / System Icon** | Any `.svg`/`.png` file or GNOME icon theme name | Picked in Preferences |

> Uninstalled systemd services are automatically hidden from the dropdown (configurable in Preferences) and appear automatically once installed.

---

## 📦 Installation

### Requirements
- **GNOME Shell** `45`, `46`, or `47`
- `systemd` (cgroup v2 recommended for native `freeze`/`thaw` pause)
- `glib-compile-schemas` (`libglib2.0-bin` on Ubuntu/Debian)
- `pkexec` (Polkit, pre-installed on GNOME desktops)

### Install from Source

```bash
# 1. Clone into your GNOME Shell extensions directory
git clone https://github.com/<your-username>/devdeck.git \
  ~/.local/share/gnome-shell/extensions/custom-sysmon@local.dev

# 2. Compile GSettings schemas
glib-compile-schemas \
  ~/.local/share/gnome-shell/extensions/custom-sysmon@local.dev/schemas

# 3. Reload GNOME Shell
#    - Wayland: Log out and log back in
#    - X11: Press Alt + F2, type 'r', and press Enter

# 4. Enable the extension
gnome-extensions enable custom-sysmon@local.dev
```

---

## ⚙️ Configuration

Open **DevDeck Preferences** in any of three ways:
1. Click **Pengaturan Server & Posisi...** at the bottom of the DevDeck top bar menu.
2. Open **Extension Manager** and click the gear icon next to **DevDeck**.
3. Run from terminal:
   ```bash
   gnome-extensions prefs custom-sysmon@local.dev
   ```

### Adding Custom Dev Servers

In **Daftar Server → Tambah Service**, choose **Custom Command** to manage any non-systemd dev process:

| Example | Start Command | Stop Command | Process Pattern |
| --- | --- | --- | --- |
| **XAMPP / LAMPP** | `pkexec /opt/lampp/lampp start` | `pkexec /opt/lampp/lampp stop` | `/opt/lampp` |
| **Laravel Dev** | `php /path/to/app/artisan serve` | *(optional — uses SIGTERM)* | `artisan serve` |
| **Ollama** | `ollama serve` | *(optional — uses SIGTERM)* | `ollama serve` |

---

## 🗂️ Project Structure

```text
.
├── extension.js            # GNOME Shell top bar indicator, dropdown UI & live repositioning
├── prefs.js                # GTK4 / Libadwaita Preferences window
├── serviceManager.js       # Async polling, Start/Pause/Stop engine, bulk actions & auto-detect
├── stylesheet.css          # Minimal monochrome top bar & dropdown styling
├── metadata.json           # Extension manifest (v1.0.0)
├── icons/                  # 13 custom monochrome symbolic SVGs
└── schemas/
    ├── org.gnome.shell.extensions.custom-sysmon.gschema.xml
    └── gschemas.compiled
```

---

## 🛠️ Troubleshooting

- **Extension updates or Settings icon not showing after install?**
  On **Wayland**, GNOME Shell caches extension metadata (`prefs.js` and ES modules) for the duration of the session. **Log out and log back in** to reload cleanly.
- **Stopping Docker automatically restarts it?**
  DevDeck automatically stops both `docker.service` and `docker.socket` together so socket activation won't silently respawn the daemon.
- **Check extension status & logs:**
  ```bash
  gnome-extensions info custom-sysmon@local.dev
  journalctl -f -o cat /usr/bin/gnome-shell
  ```

---

## 📄 Changelog

### `v1.0.0`
- Rebranded to **DevDeck** — complete rewrite into a local development server manager.
- Added Start, Pause (`systemctl freeze`/`thaw`, `docker pause`, `SIGSTOP`/`SIGCONT`), and Stop controls with batched bulk actions.
- Added 13 monochrome white symbolic icons for live top bar status without background clutter.
- Added live Left / Center / Right panel positioning + index ordering.
- Added GTK4 / Libadwaita Preferences UI with one-click Auto-Detect for systemd services and Docker containers.

---

## 📝 License

Released under the [MIT License](LICENSE).
