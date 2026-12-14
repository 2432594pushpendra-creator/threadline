require('dotenv').config();

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');

const { connectDB } = require('./config/db');
const { attachUser, verifySameOrigin } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const { router: postRoutes } = require('./routes/posts');
const userRoutes = require('./routes/users');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(verifySameOrigin);
app.use(attachUser);

app.use('/', authRoutes);
app.use('/', postRoutes);
app.use('/', userRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page not found',
    statusCode: 404,
    message: 'The page you are looking for does not exist.',
  });
});

// Centralized error handler — never leak raw error details to the browser
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  if (res.headersSent) {
    return next(err);
  }
  return res.status(500).render('error', {
    title: 'Something went wrong',
    statusCode: 500,
    message: 'An unexpected error occurred on the server. Please try again.',
  });
});

async function startServer() {
  await connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
