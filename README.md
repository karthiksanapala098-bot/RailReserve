# RailReserve — Smart Railway Reservation System

RailReserve is a full-stack railway reservation and operations platform built with React, Vite, Tailwind CSS, Express, Node.js, and MongoDB/Mongoose.

> **Important Notice**: RailReserve is an independent reservation system using clearly labeled **demo railway network schedules and fares**. It does **not** claim official IRCTC integration.

## Key Features
- **Train Search & Smart Recommendations**: Search by source station, destination station, and journey date; filter by coach class, departure window, and maximum fare; compare fares and durations; automatically highlight **Cheapest**, **Fastest**, and **Best Value** trains.
- **Interactive Coach & Seat Selection**: View visual berth/seat maps (sleeper and chair car layouts), lock selected seats atomically for 6 minutes to prevent concurrent double reservations, and enter passenger details with automatic server-side fare calculation.
- **Instant Unique PNR & PDF E-Tickets**: Confirm bookings atomically, receive a unique RailReserve PNR (`RR...`), inspect booking status publicly or inside your account, and download clean formatted PDF e-tickets.
- **Customer Dashboard**: View personal travel statistics, upcoming and past journeys, cancellations and refund amounts, and manage profile details.
- **Secure Admin Operations Portal**: First-run inline administrator claim (or `ADMIN_EMAIL` / `ADMIN_PASSWORD` env vars), total users/trains/bookings KPIs, revenue & cancellation tracking, live Recharts analytics (revenue trend, popular routes, class breakdown, train occupancy), train CRUD + route schedule editor, customer management, booking ledger, and audit logs.

## Persistence Modes
RailReserve defines all **7 Mongoose collections** in `server/models/index.ts`:
- `Users`
- `Trains`
- `Stations`
- `Bookings`
- `JourneyInventory`
- `SeatHolds`
- `AdminLogs`

- **With `MONGODB_URI` configured** (MongoDB Atlas or self-hosted): RailReserve connects directly via Mongoose using conditional atomic seat updates (`$nin` + `$addToSet`), unique indexes, and TTL seat hold expiry.
- **Without `MONGODB_URI` in preview**: RailReserve seamlessly operates against an atomic mutex-locked local store (`.data/railreserve-db.json`) with identical schema, seat-locking, and double-booking protection so every flow persists across restarts.

## Environment Variables
See `.env.example`:
- `MONGODB_URI` — Optional MongoDB connection string.
- `JWT_SECRET` — Optional signing secret for session JWTs (defaults to an ephemeral CSPRNG secret when unset).
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — Optional pre-configured administrator account credentials.

## Development
```bash
npm install
npm run dev
```
The full-stack server runs on port `3000`.

WEBSITE LINK: https://railreserve.ai.studio
