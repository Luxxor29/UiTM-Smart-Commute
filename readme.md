# SmartCommute 🚌

A campus navigation web app that helps UiTM Shah Alam students and staff decide when to leave and how to get to class on time.

Built as a group project for **CSC577 Software Engineering: Theories and Principles**.

> **Status:** working prototype. Routes, travel times and congestion data are sample data for now.

## Features

- Sign up and log in, with separate student and admin access
- Interactive campus map
- Commute options for motorcycle, car and UiTM shuttle bus
- Cost and time comparison table
- Personal buffer time based on home type (high rise, flat or landed)
- Profile settings for home location, faculty and buffer
- Hourly congestion chart for each campus gate
- Admin dashboard for faculties, gates and shuttle stops

## Coming next

- [ ] Real routes and travel times with Google Maps
- [ ] Python (FastAPI) server with Firebase Firestore
- [ ] Smart search in English and Malay using an LLM

## Built with

- HTML, CSS and JavaScript
- Tailwind CSS
- Leaflet and OpenStreetMap (will be changed to GoogleMaps)
- Chart.js
- bcrypt.js

## Try it

1. Download or clone this repository.
2. Open `index.html` in your browser. You need an internet connection for the map and styles.
3. Sign up for a new account, or use a demo login:

| Role | Username | Password |
|---|---|---|
| Student | `student` | `0000` |
| Admin | `admin` | `0000` |

Accounts are saved only in your own browser, so please don't use a real password.

## Pages

| File | Purpose |
|---|---|
| `index.html` | Landing page |
| `login.html` / `signup.html` | Log in and sign up |
| `map.html` | Main map and commute options |
| `settings.html` | Profile and buffer settings |
| `admin.html` | Admin dashboard |

## Team

CS2304A, Group 5

- Luqman
- Adib
- Hafizi
- Ilman