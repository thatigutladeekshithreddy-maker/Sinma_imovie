# CineVault — Movie Discovery, Watchlist & Cinema Seat Booking Platform

CineVault is a full-stack **MERN** (MongoDB, Express, React, Node.js) web application for discovering movies by genre and screening format, managing a personal watchlist, receiving tailored recommendations, booking animated theater seats, and administering the movie catalog.

---

## Features by Role

### Visitor (Public)
- **Home Spotlight:** Animated featured movie hero, Trending Now, and Popular Picks sections.
- **Movie Types & Screening Formats:** Filter and view movies with distinct format badges (`IMAX`, `4DX`, `3D`, `Dolby Atmos`, `2D`) and movie types (`Sci-Fi Epic`, `Action Thriller`, `Blockbuster`, `Indie`, `Animation`, `Classic`).
- **Category & Keyword Search:** Search movies by title, genre, director, actor, or keywords with sorting and pagination.
- **Movie Details:** View poster, synopsis, release date, duration, language, director, cast & crew cards, audience reviews, HTML5 `<video>` trailer preview, and similar movies.

### Registered User (`user`)
- **Authentication:** Secure JWT registration, login, and logout (users cannot self-register as admin).
- **Watchlist & Favorites:** Add/remove movies, track watch status (`Plan to Watch`, `Watching`, `Watched`), mark favorites, and edit personal notes.
- **Animated Ticket & Seat Booking:** Choose screening format, date, and showtime; pick seats on a glowing curved-screen cinema seat map (including VIP Recliner Row `F`); complete mock payment to receive an animated E-Ticket Pass with Transaction ID; view or cancel tickets under **My Tickets**.
- **Personalized Recommendations:** Tailored movie suggestions based on favorite genres (editable in Profile or Recommendations) and watchlist history.
- **Ratings & Reviews:** Submit, update, or delete reviews (1–10) that dynamically recalculate each movie's average rating.

### Administrator (`admin`)
- **Admin Studio Dashboard:** Overview KPIs (movies, genres, users, confirmed tickets, watchlist saves, reviews) plus recent movies and bookings tables.
- **Manage Movies:** Full CRUD with poster file upload (`multer` to `server/uploads/`), movie type & format configuration, cast editor, and Featured/Trending flags.
- **Manage Categories:** Create, edit, toggle active status, and delete movie genres (blocks deleting genres assigned to existing movies).
- **Manage Users:** Search/filter users, edit name/role/active status, and remove non-self accounts.

---

## Tech Stack

- **Backend:** Node.js, Express (`type: module`), MongoDB, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `cors`, `dotenv`
- **Frontend:** React 18, Vite, Tailwind CSS (dark slate & indigo theme + custom cinema animations), `react-router-dom` v6, `axios`, `lucide-react`

---

## Folder Structure (MVC Architecture)

```text
StarterPack/
├── .gitignore
├── README.md
├── server/                       # Express + Mongoose API (MVC)
│   ├── config/db.js              # MongoDB connection helper
│   ├── models/                   # M: Mongoose Schemas (User, Movie, Category, Watchlist, Review, Booking)
│   ├── controllers/              # C: Business logic & request/response handling
│   ├── routes/                   # URL-to-controller mappings
│   ├── middleware/               # protect, authorize(...roles), uploadPoster (multer), errorHandler
│   ├── utils/generateToken.js    # JWT signing utility
│   ├── uploads/                  # Uploaded & seeded poster assets served statically at /uploads
│   ├── seed.js                   # Seeds admin, users, categories, 14 movies, reviews, watchlist & bookings
│   ├── app.js                    # Express app configuration & route mounting
│   └── server.js                 # Entry point connecting DB & starting HTTP server
└── client/                       # React + Vite Frontend (View & Services)
    └── src/
        ├── components/           # Reusable UI (Navbar, Sidebar, MovieCard, SeatBookingModal, Modal, Table, etc.)
        ├── context/AuthContext.jsx
        ├── layouts/DashboardLayout.jsx
        ├── pages/                # Role-aware Views (Home, Categories, MovieDetails, Watchlist, Bookings, Admin*)
        ├── services/             # Axios API modules using services/api.js
        ├── App.jsx               # Route definitions & ProtectedRoute role guards
        └── index.css             # Tailwind + custom cinema & seat animations
```

---

## Setup Instructions

### Prerequisites
- **Node.js** (v18+ recommended)
- **MongoDB** running locally on `mongodb://localhost:27017` (or a MongoDB Atlas URI)

### 1. Configure Environment Variables
Copy the example `.env` files if not already created:
```bash
# Inside server/
cp .env.example .env

# Inside client/
cp .env.example .env
```
Default `server/.env`:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://localhost:27017/cinevault_movies
JWT_SECRET=cinevault_dev_jwt_secret_key_2026
```
Default `client/.env`:
```env
VITE_API_URL=http://localhost:5000/api
```

### 2. Install Dependencies
```bash
cd server
npm install

cd ../client
npm install
```

### 3. Seed Sample Data
```bash
cd server
npm run seed
```
This seeds 7 categories, 14 movies (with generated SVG posters in `server/uploads/`), 3 user accounts, sample watchlist items, reviews, and seat bookings.

### 4. Start Development Servers
Open two terminals:
```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd server
npm run dev

# Terminal 2 — Frontend Vite App (http://localhost:5173)
cd client
npm run dev
```

---

## Seeded Login Accounts

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@cinevault.com` | `Admin@123` |
| **User 1** | `alex@cinevault.com` | `User@123` |
| **User 2** | `maya@cinevault.com` | `User@123` |

---

## REST API Reference

| Method | Endpoint | Access | Controller |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | `registerUser` |
| `POST` | `/api/auth/login` | Public | `loginUser` |
| `GET` | `/api/auth/me` | Logged-in | `getUserProfile` |
| `PUT` | `/api/auth/me` | Logged-in | `updateMyProfile` |
| `GET` | `/api/movies/home` | Public | `getHomeMovies` |
| `GET` | `/api/movies/recommendations` | Logged-in | `getRecommendedMovies` |
| `GET` | `/api/movies` | Public | `getMovies` |
| `GET` | `/api/movies/:id` | Public | `getMovieById` |
| `POST` | `/api/movies/upload-poster` | Admin | `uploadMoviePoster` |
| `POST` | `/api/movies` | Admin | `createMovie` |
| `PUT` | `/api/movies/:id` | Admin | `updateMovie` |
| `DELETE` | `/api/movies/:id` | Admin | `deleteMovie` |
| `GET` | `/api/categories` | Public | `getCategories` |
| `GET` | `/api/categories/:id` | Public | `getCategoryById` |
| `POST` | `/api/categories` | Admin | `createCategory` |
| `PUT` | `/api/categories/:id` | Admin | `updateCategory` |
| `DELETE` | `/api/categories/:id` | Admin | `deleteCategory` |
| `GET` | `/api/watchlist` | Logged-in | `getMyWatchlist` |
| `POST` | `/api/watchlist` | Logged-in | `addToWatchlist` |
| `PUT` | `/api/watchlist/:id` | Owner | `updateWatchlistItem` |
| `DELETE` | `/api/watchlist/:id` | Owner | `removeFromWatchlist` |
| `GET` | `/api/reviews/movie/:movieId` | Public | `getMovieReviews` |
| `POST` | `/api/reviews` | Logged-in | `upsertReview` |
| `DELETE` | `/api/reviews/:id` | Owner / Admin | `deleteReview` |
| `GET` | `/api/bookings/seats` | Public | `getOccupiedSeats` |
| `GET` | `/api/bookings` | Logged-in | `getMyBookings` |
| `POST` | `/api/bookings` | Logged-in | `createBooking` |
| `PUT` | `/api/bookings/:id/cancel` | Owner / Admin | `cancelBooking` |
| `GET` | `/api/bookings/admin/all` | Admin | `getAllBookings` |
| `GET` | `/api/users/stats` | Admin | `getAdminStats` |
| `GET` | `/api/users` | Admin | `getUsers` |
| `GET` | `/api/users/:id` | Admin | `getUserById` |
| `PUT` | `/api/users/:id` | Admin | `updateUser` |
| `DELETE` | `/api/users/:id` | Admin | `deleteUser` |

---

## Screenshots

- `[Placeholder: Home Page — Featured Spotlight, Trending & Popular Movies]`
- `[Placeholder: Movie Details & Cast Grid]`
- `[Placeholder: Animated Theater Seat Map & Confirmed E-Ticket Pass]`
- `[Placeholder: Watchlist & Personalized Recommendations]`
- `[Placeholder: Admin Studio Dashboard & Movie Manager]`
