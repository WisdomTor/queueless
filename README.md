# QueueLess

> **Your time matters. Don't stand in line.**

QueueLess is a responsive campus queue management web application built for the **Federal University of Technology, Minna (FUTMINNA)**. Instead of physically standing in long queues at campus service centres, students can join queues remotely, receive a sequential ticket number, track their live position and estimated wait time, and arrive right when it is their turn.

---

## Features

### 1. FUTMINNA Landing Page
- Clean, minimal overview introducing QueueLess for Bosso & Gidan Kwano campuses.
- **Live Campus Queue Snapshot** displaying real-time waiting counts and estimated wait times across active service centres.
- Direct entry points to the **Student Dashboard** and **Staff Console**.

### 2. Student Dashboard
- **Service Centres**: Pre-configured with **Main Cafeteria** (`3 min` avg service), **School Clinic** (`8 min` avg service), and **ICT Centre** (`5 min` avg service), plus any custom centres added by staff.
- **Live Queue Metrics**: Shows the current number of people waiting and estimated wait time for each centre.
- **Remote Queue Joining**: One-click **Join Queue** (with optional student name) issues a unique sequential ticket number (e.g., `CAF-105`, `CLN-103`, `ICT-104`).
- **Active Ticket Tracking**: Displays the student's **ticket number**, **queue position**, **number of people ahead**, **estimated waiting time**, and counter-call status.
- **Cancel Ticket**: Allows students to leave a queue at any time, immediately updating positions and wait times for everyone behind them.

### 3. Staff Dashboard
- **Student / Staff View Switch**: Instant toggle between Student and Staff views operating on the exact same underlying queue data.
- **Now Serving & Active Queue**: Displays the currently called ticket alongside the ordered FIFO queue table.
- **Call Next & Mark as Served**: Dequeues the next student to the counter or marks the current student as served, automatically recalculating all remaining queue positions and wait times.
- **Staff-Only Add Location Form**: Dedicated view inside the Staff Dashboard allowing staff to create new campus service locations (name, unique ticket prefix, average service time, building/room, hours, description, and icon) with validation and a live student-card preview.

### 4. Queue Logic & Persistence
- Backed by an explicit FIFO `Queue<T>` class (`src/lib/queue.ts`).
- Independent queue and strictly sequential ticket counter per service centre.
- Wait time formula: `estimatedWaitMinutes = peopleAhead * avgServiceTimeMinutes`.
- Persists to `localStorage` (`queueless_campus_queue_v1`) and synchronizes automatically across browser tabs via the `storage` event.
- Pre-seeded with sample students for immediate demonstration without sign-up, plus a **Reset Demo** button in the header.

---

## Tech Stack

- **Framework**: React 19 + TypeScript
- **Build Tool**: Vite 8
- **Styling**: Tailwind CSS v4
- **Icons**: Lucide React
- **State & Persistence**: Client-side FIFO `Queue<T>` + `localStorage`

---

## Project Structure

```text
├── index.html                  # App entry HTML & Google Fonts (Plus Jakarta Sans, JetBrains Mono)
├── metadata.json               # App metadata
├── package.json                # Dependencies and npm scripts
└── src/
    ├── App.tsx                 # Root state, view navigation, and cross-tab localStorage sync
    ├── index.css               # Tailwind CSS v4 theme configuration
    ├── main.tsx                # React mount point
    ├── lib/
    │   ├── queue.ts            # FIFO Queue<T> class, service centre config, seed data & actions
    │   └── centreIcons.ts      # Icon mapping for default and staff-created locations
    └── components/
        ├── LandingPage.tsx     # FUTMINNA landing page with live queue snapshot
        ├── StudentDashboard.tsx# Student queue joining, ticket tracking, and cancellation
        └── StaffDashboard.tsx  # Staff queue console (Call Next, Mark as Served, Add Location)
```

---

## Getting Started

### Prerequisites
- Node.js 18+ and npm

### Installation & Local Development

```bash
# Install dependencies
npm install

# Start the development server on port 3000
npm run dev
```

### Type-Check & Production Build

```bash
# Run TypeScript type check
npm run lint

# Build for production
npm run build

# Preview production build locally
npm run preview
```

---

## Live Demo Walkthrough

1. **Explore the Landing Page**: Review the live waiting counts for Main Cafeteria, School Clinic, and ICT Centre, then click **Join a Queue**.
2. **Join as a Student**: Optionally type a student name and click **Join Queue** on any centre to receive a sequential ticket (e.g., `CAF-105`) with live position and wait estimate.
3. **Serve from Staff Console**: Switch to **Staff Dashboard**, select the same centre, and click **Call Next** followed by **Mark as Served** to watch remaining queue positions and wait times update automatically.
4. **Add a New Location (Staff Only)**: Click **Add Location** in the Staff Console to create a new FUTMINNA service desk (such as *Campus Library Desk*), then switch back to **Student Dashboard** to see it live.
5. **Reset Anytime**: Click **Reset Demo** in the top bar to restore the initial seeded demo queues.
