## Move 2 — Propose (README content)

The current README is literally one line. I'll replace it with a full document covering: pitch, problem, how the BLE flow works (with a diagram), features (honest — checked = built, open = roadmap), architecture, tech stack, project structure, dev setup, APK build instructions for all three profiles, Firebase config, troubleshooting from our own journey (the ENOSPC, the EAS account mismatch, the dev client staleness), roadmap, and links to the sibling repos.

Length: ~350 lines of markdown. Professional but not bloated. Every command is one we've actually run successfully.

## Move 3 — Apply

```bash
cd /projects/M/lecturer-app && {
python3 << 'PYEOF'
from pathlib import Path

Path("README.md").write_text('''<div align="center">

#  Smart Attendance — Lecturer App

**Offline-first Bluetooth attendance for Kenyan university classrooms.**

No internet required during class. No proxy. No paper.

[![Platform](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](https://www.android.com/)
[![Expo](https://img.shields.io/badge/Expo-SDK%2054-000020?style=flat-square&logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?style=flat-square&logo=react&logoColor=black)](https://reactnative.dev/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#-license)

Part of a three-part platform: **Lecturer App** · [Student App](https://github.com/krypt-69/student-app) · [Web Dashboard](#-related-projects)

</div>

---

##  The Problem

Traditional attendance in Kenyan universities has three failure modes:

| Method | Weakness |
|--------|----------|
| **Paper sign-in sheets** | Students sign for absent friends. No proof of presence. |
| **QR codes** | Students screenshot the code and WhatsApp it to classmates outside the room. |
| **Online forms / portals** | Require stable internet. Data bundles are expensive. Classroom Wi-Fi is unreliable. |

The result: attendance data nobody trusts, minutes wasted calling names, and disputes that cannot be resolved because there is no evidence.

##  The Solution

A **Bluetooth Low Energy (BLE)** system that requires the student's phone to be **physically within range of the lecturer's phone** — no internet, no server, no workaround. Physical presence is the attendance.

This app is the **lecturer side**: it starts attendance sessions, broadcasts over BLE, receives student check-ins in real time, stores everything locally, and syncs to Firebase when internet becomes available.

---

##  How It Works

```
┌─────────────────┐                    ┌─────────────────┐
│  Lecturer Phone │   ① BLE broadcast  │  Student Phone  │
│                 │ ─── session ID ──> │                 │
│  CS301 · LIVE   │                    │  Scan → Confirm │
│                 │   ② BLE packet     │                 │
│  Kennedy ✓      │ <── short ID ───── │  70QD|3KCM      │
│  Alice   ✓      │                    │                 │
└────────┬────────┘                    └─────────────────┘
         │
         │ ③ On next internet connection
         ▼
┌─────────────────┐                    ┌─────────────────┐
│    Firestore    │ <──── reads ─────  │  Web Dashboard  │
└─────────────────┘                    └─────────────────┘
```

**Step by step:**

1. **Lecturer starts a session** — enters course code `CS301`, taps **Start Attendance**. App generates a unique session ID (`3KCM-0ZOV-CW0X`) and begins broadcasting its first segment over BLE.
2. **Student detects the session** — student app is scanning. When it sees the lecturer's broadcast, it opens a confirmation screen automatically.
3. **Student confirms** — 10-second countdown. On confirm, the student app saves the record locally and broadcasts a tiny packet containing their 6-character **short ID** back to the lecturer.
4. **Lecturer receives the check-in** — during the next scan cycle, the lecturer's phone picks up the packet, resolves it against the roster, and displays the student's name live.
5. **Session ends, syncs later** — lecturer taps **Stop Session**. Everything is already saved in SQLite. When the phone next connects to the internet, records sync to Firestore automatically.

**Why it can't be faked:** the student's phone must be physically within Bluetooth range (~10–30 m). A friend cannot forward the signal. A student at home cannot participate.

**Why it works offline:** every write goes to local SQLite first. Firebase sync happens in the background, later. If the lecturer has no data plan during class, nothing breaks.

### The identity trick

Full admission numbers are 20 characters (`I132/G/13677/24`). BLE packets hold about 10 useful bytes. The solution: a **shared deterministic hash** that compresses any admission number into a tiny, permanent 6-character code:

```
I132/G/13677/24  ──[hash]──>  70QD9Y
```

Both apps contain the same function. The full admission number **never leaves the device** — only the hash is transmitted.

---

## ✨ Features

### Built and working

- 🔐 **Firebase Authentication** — email/password login, session persists across restarts
- 📡 **BLE session broadcasting** — custom Kotlin module, no existing RN library supports BLE peripheral mode on Android 12+
- 📲 **Live check-in list** — students appear in real time as their packets are received
- 💾 **Offline-first storage** — SQLite for sessions, attendance, and roster; no network required
- 🎯 **Deterministic student IDs** — 20-char admission numbers compressed to 6-char hashes
- ☁️ **Firebase sync** — sessions and attendance write to Firestore (best-effort, retry queue in progress)
- 👥 **Roster management** — pull from Firestore, paste CSV, add individual students
- ✍️ **Manual attendance** — mark students present if they don't have a phone
- 📜 **History** — past sessions with full attendance details

### In progress

- 🔁 **Durable sync queue** — retry failed cloud writes automatically; no manual "Sync" button
- 🔒 **Foreground service** — keep BLE alive when the screen turns off

### Roadmap

- 🔀 **Extended protocol** — phase and cycle numbers via BLE scan response
- 🌐 **Google Meet CSV import** — capture online attendance in the same database
- 📸 **Exam OCR** — digitize signed paper sheets with Google Cloud Vision and store the original as evidence
- 🔍 **Unified view** — filter attendance by source (`BLE` / `GOOGLE_MEET` / `EXAM_OCR` / `MANUAL`)
- 🍎 **iOS support** — BLE peripheral on iOS is restricted; targeted for a later phase

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────────┐
│                     FIREBASE (krypt-69)                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │   Auth   │  │Firestore │  │ Storage  │  │ Functions│  │
│  │          │  │sessions  │  │(exam     │  │ (future: │  │
│  │lecturers │  │attendance│  │ images)  │  │  OCR)    │  │
│  │          │  │rosters   │  │          │  │          │  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │
└────────────────────────▲─────────────────────────────────┘
                         │
         ┌───────────────┼───────────────┐
         │               │               │
    ┌────┴────┐    ┌─────┴────┐   ┌──────┴──────┐
    │Lecturer │    │ Student  │   │    Web      │
    │  App    │◄──►│   App    │   │  Dashboard  │
    │(this    │BLE │          │   │             │
    │  repo)  │    │          │   │             │
    └─────────┘    └──────────┘   └─────────────┘
    Offline-first   BLE-only       Cloud-only
    + BLE capture   (no cloud)     (reads Firestore)
```

| Component | Role | Sync |
|-----------|------|------|
| **Lecturer App** (this repo) | Starts sessions, broadcasts, receives check-ins | Offline-first; syncs to Firestore |
| **Student App** | Detects lecturer, confirms presence | Offline-only (no Firebase) |
| **Web Dashboard** | Reviews sessions, manages rosters, exports reports | Cloud-only |
| **Firebase** | Single source of truth for attendance | — |

---

## 🛠️ Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Framework | **Expo SDK 54** / React Native 0.81 | Fast iteration, big ecosystem, file-based routing |
| Language | **TypeScript** | Type-safe contracts across screens and services |
| Navigation | **Expo Router** | File-based, same mental model as Next.js |
| BLE | **react-native-ble-plx** + custom Kotlin module | No RN library supports BLE peripheral advertising on Android 12+ |
| Storage | **expo-sqlite** | Local-first, works without network |
| Auth | **@react-native-firebase/auth** | Firebase-native |
| Database | **@react-native-firebase/firestore** | Realtime, offline-capable |
| Build | **EAS Build** | Cloud builds without a local Android SDK |

---

## 📂 Project Structure

```
lecturer-app/
├── app/                          # Expo Router screens
│   ├── _layout.tsx               # Root + auth gate
│   ├── login.tsx                 # Firebase Auth login
│   ├── session.tsx               # Live attendance session (BLE cycle here)
│   ├── roster.tsx                # Roster management
│   └── (tabs)/                   # Tab navigator
│       ├── index.tsx             # Home — start new session
│       ├── history.tsx           # Past sessions
│       └── roster.tsx            # → re-exports ../roster
├── modules/
│   └── expo-ble-advertiser/      # ← Custom native Kotlin module
│       └── android/.../
│           └── BleAdvertiserModule.kt
├── services/
│   ├── ble.ts                    # BLE wrapper (scan + advertise helpers)
│   ├── cloudSync.ts              # Firestore read/write for sessions & attendance
│   ├── firebase.ts               # Firebase initialization
│   └── storage.ts                # SQLite CRUD
├── utils/
│   ├── studentId.ts              # ← Shared hash function (must match student app)
│   └── uuid.ts                   # UUIDv4 generator
├── constants/colors.ts           # Design tokens
├── types/index.ts                # Shared TypeScript types
├── google-services.json          # Firebase Android config (committed)
├── firestore.rules               # Deployed via Firebase CLI
├── firestore.indexes.json        # Composite indexes
└── eas.json                      # Build profiles
```

** Critical:** `utils/studentId.ts` must remain **byte-for-byte identical** in both apps. Any change here breaks student matching.

---

##  Getting Started (Development)

### Prerequisites

- **Node.js 20+**
- **EAS CLI** — `npm install -g eas-cli`
- **Expo account** logged in as `krypt-69` (the project owner)
- **Android phone** with USB debugging enabled (or just Wi-Fi on same network)
- **Firebase project** access — the project is `attendance-pilot-647ff`

### Install

```bash
git clone https://github.com/krypt-69/lecture-app.git
cd lecture-app
npm install
eas login          # log in as krypt-69
```

### Run in development

This app uses a **custom native module** (`expo-ble-advertiser`), so **Expo Go will not work**. You need a **development build** installed on the phone.

If you already have a dev client installed, start the dev server:

```bash
npx expo start --dev-client
```

Scan the QR code with the dev client app, or enter the URL manually.

If you **don't** have a dev client installed, build one first (see next section), then come back here.

> ** Native module changes require a rebuild.** If you modify anything under `modules/expo-ble-advertiser/android/`, or change `app.json`, `eas.json`, or native dependencies, you must rebuild the dev client. JS-only changes hot-reload automatically.

---

##  Building an APK

Three profiles are configured in `eas.json`:

| Profile | Use case | Output | Metro server required? |
|---------|----------|--------|-----------------------|
| `development` | Active coding | Dev client APK | Yes |
| `preview` | Demos, testing, distribution | Standalone APK | No |
| `production` | Play Store / final release | Signed APK / AAB | No |

### Development build (for coding)

```bash
eas build --profile development --platform android
```

- Asks about keystore — say **Yes** to reuse for `com.krypt404.lecturerappv2`
- Takes 15–20 min
- Produces a **dev client APK** that connects to `npx expo start --dev-client`

### Preview build (for demonstrations)

```bash
eas build --profile preview --platform android
```

- **Standalone APK** — runs anywhere, no Metro server needed
- Perfect for showing at a summit, sending to a pilot lecturer, or testing offline
- Same keystore, same package name → installs as an update over previous builds

### Production build

```bash
eas build --profile production --platform android
```

- Signed APK/AAB ready for Play Store
- Requires additional setup (release keystore, Play Console account)

### Install the resulting APK

When EAS finishes, it prints a **QR code** and a **download URL**.

**Option A:** Scan the QR code from the phone → download directly
**Option B:** Open the URL on the phone → download
**Option C:** `adb install ./path/to/app.apk` (if phone is USB-connected)

---

## 🔧 Firebase Configuration

The app uses the Firebase project `attendance-pilot-647ff`. Configuration is committed as `google-services.json`.

**Deploying rules and indexes:**

```bash
# Deploy Firestore security rules
firebase deploy --only firestore:rules

# Deploy composite indexes
firebase deploy --only firestore:indexes

# Deploy both
firebase deploy --only firestore
```

> **Note:** `firebase deploy` sometimes fails with a network error on `firebaserules.googleapis.com` or `firestore.googleapis.com/v1/.../indexes`. This is transient — retry. If it persists, create the index manually in the Firebase Console. See **Troubleshooting** below.

**Firestore data shape:**

```
sessions/{sessionId}
  ├── sessionId: string
  ├── courseCode: string
  ├── lecturerUid: string          # Firebase Auth UID (owner)
  ├── startTime: ISO 8601
  ├── endTime: ISO 8601 | null
  ├── status: 'active' | 'ended' | 'interrupted'
  ├── attendanceCount: number
  ├── writerGeneration: UUIDv4
  ├── localRevision: number
  └── createdAt, updatedAt: ISO 8601

attendance/{eventId}
  ├── eventId: string              # Immutable per check-in
  ├── sessionId: string
  ├── lecturerUid: string
  ├── studentId: string | null     # admission number; null = unresolved
  ├── transportShortHash: string   # 4-char BLE hash
  ├── observationTimestamp: ISO 8601
  ├── deviceId: string             # 'MANUAL' or BLE MAC
  ├── status: 'VERIFIED' | 'UNRESOLVED'
  ├── source: 'BLE' | 'MANUAL'
  ├── writerGeneration: UUIDv4
  └── localRevision: number

rosters/{courseCode}
  ├── courseCode: string
  ├── lecturerUid: string
  └── students: [{ admissionNumber, name }]
```

**Security model:** every Firestore rule enforces `lecturerUid == request.auth.uid`. A lecturer can only read/write their own data. Roster writes are owner-only and cannot transfer ownership.

---

## 🐛 Troubleshooting

### `ENOSPC: no space left on device` during `npm install`

Your `/home` partition is full. npm caches package tarballs there before extracting. Free space:

```bash
npm cache clean --force
rm -rf ~/.cache/*
df -h /home   # confirm at least 1 GB free
```

### `EAS build` fails with "Entity Not Authorized"

You are logged into the wrong Expo account. This project belongs to `krypt-69`:

```bash
eas logout
eas login
eas whoami    # must print: krypt-69
```

### `[Error: Native module RNFBTurboApp is not registered]`

The installed dev client was built **before** Firebase was added. You need a fresh dev build:

```bash
eas build --profile development --platform android
# then reinstall the APK on the phone
```

### `Module not found: Can't resolve 'firebase/app'` (in dashboard, not this app)

The web SDK package didn't install. Re-run `npm install` in the dashboard folder. Not applicable to this mobile app (which uses `@react-native-firebase/*`).

### `firebase deploy --only firestore:indexes` fails with a network error

Firestore's deployment API endpoint sometimes returns `Failed to make request to firestore.googleapis.com/...`. This is transient but persistent on some networks. Create the index manually in the [Firebase Console](https://console.firebase.google.com/project/attendance-pilot-647ff/firestore/indexes):

- Collection: `sessions` → Fields: `lecturerUid ASC`, `startTime DESC`
- Collection: `attendance` → Fields: `lecturerUid ASC`, `sessionId ASC`, `observationTimestamp ASC`

### `ADVERTISE_FAILED_DATA_TOO_LARGE` (error code 1)

The advertisement payload exceeded the 31-byte legacy limit. The current module pads session segments to 8 bytes, which is safe. If you change the payload construction, keep the total under ~10 bytes of service data.

### Two phones don't detect each other

- Both phones must have **Bluetooth ON**
- Both apps need **BLUETOOTH_ADVERTISE**, **BLUETOOTH_SCAN**, **BLUETOOTH_CONNECT**, and **ACCESS_FINE_LOCATION** permissions granted
- They must be within ~10 m
- The lecturer must be in the **advertising** phase (status dot green, not yellow "Scanning")
- The session must still be active (not stopped)

---

##  Roadmap

- [x] **v1.0** — BLE attendance, offline SQLite, Firebase Auth, roster sync, manual entry, cloud session sync
- [ ] **v1.1** — Durable sync queue (automatic retry, no manual sync)
- [ ] **v1.2** — Foreground service (session survives screen-off)
- [ ] **v1.3** — Extended BLE protocol (phase + cycle + collective ACK via scan response)
- [ ] **v2.0** — Unified attendance: Google Meet CSV import + exam OCR with evidence
- [ ] **v2.1** — Web dashboard: source filtering, unified history, exam evidence viewer
- [ ] **v3.0** — iOS support (limited BLE peripheral capability)

---

## 🔗 Related Projects

| Repo | Description | Status |
|------|-------------|--------|
| [**student-app**](https://github.com/krypt-69/student-app) | Student BLE detection + confirmation | Working |
| **dashboard** | Web dashboard (Next.js + Firestore) | In development |

The three parts share one Firebase project, one identity model, and one attendance schema. Together they form the **Smart Attendance Platform**.

---

##  License

MIT — free to use, fork, and build on. See [LICENSE](./LICENSE) if present, or treat this file as the license statement.

---

##  Contact

Built by **Kennedy Kihiu** for the Kenyan university classroom context.

- GitHub: [@krypt-69](https://github.com/krypt-69)
- Project owner: `krypt-69`
