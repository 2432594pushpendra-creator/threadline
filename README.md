# Threadline

Threadline is a server-rendered social app built with **Node.js, Express 5, EJS, MongoDB, and Mongoose**. Users can publish short posts, comment, search the feed, and manage profiles.

**Live demo:** Not deployed yet.  
**Shared demo account:** None. Register an account when a hosted demo is available.

## Features

- Register and sign in with email or username; passwords are hashed with bcrypt
- JWT authentication in an HTTP-only cookie, with secure cookie settings in production
- Public feed with post creation, editing, and deletion for the post owner
- Comments with owner-only deletion
- Profile editing and public profile pages
- Search by post text, author name, or username; pagination on feeds and profiles
- Responsive dark interface

## Tech stack

- Node.js and Express 5
- EJS templates
- MongoDB and Mongoose
- bcrypt, jsonwebtoken, and cookie-parser
- Tailwind CSS via CDN

## Run locally

### Requirements

- Node.js
- MongoDB Atlas or a local MongoDB server

### Setup

```bash
git clone https://github.com/2432594pushpendra-creator/threadline.git
cd threadline
npm install
cp .env.example .env
```

Set these values in `.env`:

| Variable | Description |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long, unique random secret for signing authentication tokens |
| `PORT` | Optional port; defaults to `3000` |
| `NODE_ENV` | Use `development` locally and `production` behind HTTPS |

Generate a JWT secret locally with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Start the app:

```bash
npm run dev
```

Open <http://localhost:3000>. `npm start` runs the production start command.

## Deploy on Render

1. Create a MongoDB database in Atlas and allow connections from your hosting provider.
2. Create a Render **Web Service** from this repository.
3. Set the build command to `npm install` and start command to `npm start`.
4. Add `MONGODB_URI`, `JWT_SECRET`, and `NODE_ENV=production` in Render's environment settings. Render supplies `PORT` automatically.
5. Deploy, then test registration, login/logout, posting, comments, profiles, search, and pagination.
6. Add the real deployment URL and screenshots here after verifying the hosted app.

Never commit `.env` files or paste secrets into README files. No live URL or demo login has been published yet.
