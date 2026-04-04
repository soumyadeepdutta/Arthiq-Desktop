# Arthiq

Privacy-first, local-only desktop expense analyzer. Sync email (Gmail/Outlook), parse transactions, categorize with an on-device model, and store everything in a local database—no cloud, no AI in the cloud.

---

## Download (Windows)

**Current version: 0.1.0** — Windows only (64-bit). No macOS or Linux builds in this release.

Download the latest Windows build:

**[Download Arthiq for Windows](https://github.com/YOUR_ORG/Arthiq/releases/latest/download/Arthiq-Setup-0.1.0.exe)**

Replace the link above with your actual release URL once you upload the installer (e.g. to GitHub Releases).

- **Local-only** — All data stays on your machine.
- **No cloud sync** — No account or server required.
- **No AI** — Classification uses an on-device model; no data is sent to external services.
- **Privacy-first** — Your emails and transactions are never uploaded.

---

## System requirements

- **OS:** Windows 10 or Windows 11 (64-bit)
- **Disk:** ~200 MB for the app; additional space for your local database
- **Node.js:** Not required for end users (the installer includes everything)

---

## Install

1. Download the `.exe` installer from the link above.
2. Run the installer. You can use the default install path or choose another.
3. The installer creates a **desktop shortcut** and a **Start menu** entry.
4. Launch **Arthiq** from the shortcut or Start menu.

---

## First run

1. Open Arthiq. The app opens to the Dashboard.
2. To connect email (Gmail or Outlook), go to **Accounts** and add an account. You may need to set up OAuth client credentials; see [docs/setup.md](docs/setup.md) for development or advanced setup.
3. **Sync is manual only** — start a sync from the Accounts screen when you want to fetch new emails and transactions.
4. Use **Settings** to change theme, manage categories, export data, or clear all data.

---

## Documentation

For architecture, setup, and development:

- [docs/README.md](docs/README.md) — Project overview and doc index
- [docs/setup.md](docs/setup.md) — Local/dev setup and scripts
- [docs/architecture.md](docs/architecture.md) — System design

---

## License

See [LICENSE](LICENSE) in this repository.
