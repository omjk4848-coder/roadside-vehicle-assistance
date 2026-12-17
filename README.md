# Roadside Assist — Full-stack Internship Project

A responsive web application for requesting roadside vehicle assistance and booking local mechanics.

## Features
- Customer registration and login with hashed passwords
- JWT-based protected API routes
- Browse roadside services and sample mechanics
- Submit assistance requests with vehicle, location and preferred time
- View booking history and cancel eligible requests
- Mechanic/admin status-update API
- SQLite database created automatically on first run
- Responsive landing page and booking interface

## Requirements
- Node.js 18 or later
- npm

## Run locally
1. Extract the ZIP and open the project folder in VS Code.
2. Open a terminal in the project folder.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env` and change `JWT_SECRET` to a long random value.
5. Start the server:
   ```bash
   npm start
   ```
6. Open `http://localhost:3000`.

The SQLite database is created automatically at `data/roadside.db`.

## Main API routes
| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| GET | `/api/health` | API health check | No |
| POST | `/api/auth/register` | Create customer account | No |
| POST | `/api/auth/login` | Log in | No |
| GET | `/api/me` | Current account | Yes |
| GET | `/api/services` | Service catalogue | No |
| GET | `/api/mechanics` | Available mechanics | No |
| POST | `/api/bookings` | Create booking | Customer |
| GET | `/api/bookings` | List current user's bookings | Yes |
| PATCH | `/api/bookings/:id/cancel` | Cancel own booking | Customer |
| PATCH | `/api/bookings/:id/status` | Update status | Mechanic/Admin |

## Database tables
- `users`: customer/mechanic/admin account information and password hash
- `mechanics`: partner mechanic profile, service specialty and area
- `bookings`: service request, vehicle details, location, status and estimate

## Demo data
Four illustrative mechanic profiles are inserted automatically. These are fictional sample records for demonstration, not verified service providers. The website uses sample starting estimates; no payment is collected and no real mechanic is dispatched.

## Important production improvements
Before a real public launch, add HTTPS, secure HttpOnly cookie-based sessions or carefully managed token storage, rate limiting, CSRF protection where applicable, input validation, audit logs, verified mechanic onboarding, real map/geocoding and dispatch integration, notification service, payment gateway, privacy policy and automated tests. Configure a strong secret in `.env`. Never commit `.env` or the database file.

## Project flow
Customer opens website → registers/logs in → selects a service → enters vehicle and location details → booking is saved in SQLite → customer sees request status in dashboard.
