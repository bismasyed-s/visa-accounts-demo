# Visa Accounts Demo

A small Android app that keeps the accounts of a visa consultancy: client payments,
agent sales, office expenses and the monthly profit. Built as a demo for a real
client in **Mobile Application Development, Assignment 3**. All names and amounts in
the app are **fake demo data**.

## What it does

| Screen | What the owner can do |
|---|---|
| Login | Only the owner logs in (email and password) |
| Dashboard | Pick a month and see money received, expenses and **profit = received − expenses**, new sales, money still to collect, agent sales, and a **Payments due** list (overdue and next 7 days) |
| Clients | Search and add clients (name, phone, visa type, agent, agreed fee). Each card shows what is still due |
| Client details | See fee, received and balance. Add Initial, Remaining and Insurance payments, mark a payment received with one tap, edit or delete |
| Agents | Add and edit agents. See each agent's number of clients and total sales, best agent first |
| Expenses | Add, edit and delete expenses by month (rent, salaries, bills, ads, visa fees...) |

The app shows a "waking up the server" message because the free server sleeps when nobody uses it.

## Try it
- Download the Android APK: [EAS build](https://expo.dev/accounts/aleenahmned2939/projects/visa-accounts-demo/builds/690a9f4a-f3d1-4f58-9b87-229ef5b43261)
- Demo login: owner@visademo.com / Visa@2026 

  
## Screenshots

| Login | Dashboard | Clients |
|---|---|---|
| <img src="docs/login.png" width="220"> | <img src="docs/dashboard.png" width="220"> | <img src="docs/clients.png" width="220"> |

| Agents | Expenses | Add expense |
|---|---|---|
| <img src="docs/agents.png" width="220"> | <img src="docs/expenses.png" width="220"> | <img src="docs/add-expense.png" width="220"> |

## How it is built

- **App:** React Native with Expo (`app/`), built into an APK with EAS
- **Server:** Node.js + Express REST API with JWT login and bcrypt passwords (`server/`)
- **Database:** PostgreSQL on Neon (free online database)
- **Hosting:** the server runs on Vercel (free), so the app works without a laptop

### Database tables

`users`, `agents`, `clients` (agent_id → agents), `payments` (client_id → clients; type Initial/Remaining/Insurance; status Pending/Received), `expenses`. See `server/schema.sql`.

### API

| Method | Path | Purpose |
|---|---|---|
| GET | /api/health | Server and database check |
| POST | /api/auth/login | Log in, returns a token |
| GET | /api/auth/me | Current user |
| GET, POST | /api/agents | List (with clients and total sales) / add |
| PUT, DELETE | /api/agents/:id | Edit / delete (blocked if the agent has clients) |
| GET, POST | /api/clients?search= | List with received and balance / add |
| GET, PUT, DELETE | /api/clients/:id | Details with payments / edit / delete |
| POST | /api/clients/:id/payments | Add a payment |
| PUT, DELETE | /api/payments/:id | Edit / delete a payment |
| PATCH | /api/payments/:id/receive | Mark a payment received |
| GET | /api/payments/due?days= | Pending payments, oldest first |
| GET, POST | /api/expenses?month=YYYY-MM | Expenses of a month / add |
| PUT, DELETE | /api/expenses/:id | Edit / delete |
| GET | /api/dashboard?month=YYYY-MM | Monthly totals, profit, agent sales, payments due |

All routes except health and login need `Authorization: Bearer <token>`. Errors come back as `{ "error": "..." }` with status 400, 401, 404, 409 or 500.

## Run it yourself

**Server**

```
cd server
npm install
copy .env.example .env      (then fill in your own values)
npm start
```

On first start the server creates the tables and loads fake demo data.
`npm run seed` deletes everything and loads the demo data again.
`npm test` runs the API tests (only against a local database, because it resets the data).

**App**

```
cd app
npm install
npx expo start
```

Set your server address in `app/src/config.js`. Build an APK with `eas build -p android --profile preview`.

## Team
- Bisma Syed, [@bismasyed-s](https://github.com/bismasyed-s)
- Aleena Ahmed, [@alinaahmed2939](https://github.com/alinaahmed2939)
