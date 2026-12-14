# Threadline

A clean, server-rendered mini social web app built with **Node.js**, **Express 5**, **EJS**, **Mongoose**, and **MongoDB Atlas**.

## Features

- **Authentication & Sessions**
  - Register with a unique, lowercase username and email (`bcrypt` password hashing)
  - Sign in with email or username
  - Signed JWT stored in an `httpOnly`, `sameSite: "lax"` cookie (`secure` in production), expiring in 7 days
  - Graceful handling when a user is deleted from MongoDB while holding a valid token
  - `POST`-only logout to protect against accidental or forced sign-outs
- **Public Feed, Posts & Comments**
  - Public feed sorted newest-first with author names and initials avatars
  - Create posts up to 500 characters with server-side validation and live character count
  - Owner-only post editing (`GET` & `POST`) and deletion with inline confirmation
  - Separate `Comment` model allowing users to reply to posts and delete their own comments
- **Profiles, Search & Pagination**
  - Edit your display name and short bio (up to 200 characters)
  - Public profile pages at `/u/:username` (email and password are never exposed)
  - Search posts by content, author name, or username
  - Pagination at 10 posts per page across the main feed and profiles
- **Polished Dark UI**
  - Zinc dark palette with a single indigo accent (`Tailwind CSS` via CDN)
  - Shared navbar, responsive mobile menu, empty states, and inline form errors

## Project Structure

```text
.
├── app.js                 # Express 5 entry point, middleware, and error handling
├── config/
│   └── db.js              # MongoDB Atlas connection helper
├── middleware/
│   └── auth.js            # JWT verification, cookie helpers, and route guards
├── models/
│   ├── User.js            # User schema (unique lowercase email & username, bio)
│   ├── Post.js            # Post schema (max 500 chars, author ref)
│   └── Comment.js         # Comment schema (max 300 chars, post & author refs)
├── routes/
│   ├── auth.js            # /register, /login, POST /logout
│   ├── posts.js           # /, /posts/*, /comments/*
│   └── users.js           # /settings/profile, /u/:username
├── views/
│   ├── partials/          # Shared head, navbar, footer, and post-card partials
│   ├── feed.ejs
│   ├── login.ejs
│   ├── register.ejs
│   ├── edit-post.ejs
│   ├── edit-profile.ejs
│   ├── profile.ejs
│   └── error.ejs
├── .env.example
├── .gitignore
└── package.json
```

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Fill in your values:
   - `MONGODB_URI`: Your MongoDB Atlas connection string
   - `JWT_SECRET`: A long random secret string (for example, generated with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `PORT`: Optional port number (defaults to `3000`)
   - `NODE_ENV`: `development` locally, or `production` when deployed behind HTTPS

3. **Start the server**
   ```bash
   npm run dev
   ```
   Then open `http://localhost:3000` in your browser.
