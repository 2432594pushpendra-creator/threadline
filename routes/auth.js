const express = require('express');
const bcrypt = require('bcrypt');
const User = require('../models/User');
const { isDatabaseConnected } = require('../config/db');
const {
  signToken,
  getCookieOptions,
  getClearCookieOptions,
  redirectIfAuth,
} = require('../middleware/auth');

const router = express.Router();

router.get('/register', redirectIfAuth, (req, res) => {
  res.render('register', {
    title: 'Create Account',
    errors: [],
    formData: { name: '', username: '', email: '' },
  });
});

router.post('/register', redirectIfAuth, async (req, res) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('register', {
      title: 'Create Account',
      errors: ['Database is not connected yet. Configure MONGODB_URI in your .env file.'],
      formData: { name: '', username: '', email: '' },
    });
  }

  const rawName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const rawUsername = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const rawEmail = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const rawPassword = typeof req.body.password === 'string' ? req.body.password : '';

  const errors = [];

  if (!rawName || rawName.length > 60) {
    errors.push('Display name must be between 1 and 60 characters.');
  }

  if (!rawUsername || rawUsername.length < 3 || rawUsername.length > 30) {
    errors.push('Username must be between 3 and 30 characters.');
  } else if (!/^[a-z0-9_]+$/.test(rawUsername)) {
    errors.push('Username can only contain lowercase letters, numbers, and underscores.');
  }

  if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
    errors.push('Please enter a valid email address.');
  }

  if (!rawPassword || rawPassword.length < 6 || rawPassword.length > 128) {
    errors.push('Password must be between 6 and 128 characters.');
  }

  if (errors.length > 0) {
    return res.status(400).render('register', {
      title: 'Create Account',
      errors,
      formData: { name: rawName, username: rawUsername, email: rawEmail },
    });
  }

  try {
    const existingUser = await User.findOne({
      $or: [{ email: rawEmail }, { username: rawUsername }],
    }).lean();

    if (existingUser) {
      const conflictErrors = [];
      if (existingUser.email === rawEmail) {
        conflictErrors.push('An account with that email address already exists.');
      }
      if (existingUser.username === rawUsername) {
        conflictErrors.push('That username is already taken.');
      }
      return res.status(400).render('register', {
        title: 'Create Account',
        errors: conflictErrors,
        formData: { name: rawName, username: rawUsername, email: rawEmail },
      });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 12);

    const user = await User.create({
      name: rawName,
      username: rawUsername,
      email: rawEmail,
      password: hashedPassword,
    });

    const token = signToken(user._id);
    res.cookie('token', token, getCookieOptions());
    return res.redirect('/');
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(400).render('register', {
        title: 'Create Account',
        errors: ['That email or username is already registered.'],
        formData: { name: rawName, username: rawUsername, email: rawEmail },
      });
    }

    console.error('Registration error:', error);
    return res.status(500).render('register', {
      title: 'Create Account',
      errors: ['Could not create your account right now. Please try again.'],
      formData: { name: rawName, username: rawUsername, email: rawEmail },
    });
  }
});

router.get('/login', redirectIfAuth, (req, res) => {
  res.render('login', {
    title: 'Sign In',
    error: null,
    formData: { identifier: '' },
  });
});

router.post('/login', redirectIfAuth, async (req, res) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('login', {
      title: 'Sign In',
      error: 'Database is not connected yet. Configure MONGODB_URI in your .env file.',
      formData: { identifier: '' },
    });
  }

  const rawIdentifier =
    typeof req.body.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
  const rawPassword = typeof req.body.password === 'string' ? req.body.password : '';

  if (!rawIdentifier || !rawPassword) {
    return res.status(400).render('login', {
      title: 'Sign In',
      error: 'Please enter both your email/username and password.',
      formData: { identifier: rawIdentifier },
    });
  }

  try {
    const user = await User.findOne({
      $or: [{ email: rawIdentifier }, { username: rawIdentifier }],
    }).select('+password');

    if (!user) {
      return res.status(401).render('login', {
        title: 'Sign In',
        error: 'Invalid email/username or password.',
        formData: { identifier: rawIdentifier },
      });
    }

    const passwordMatches = await bcrypt.compare(rawPassword, user.password);
    if (!passwordMatches) {
      return res.status(401).render('login', {
        title: 'Sign In',
        error: 'Invalid email/username or password.',
        formData: { identifier: rawIdentifier },
      });
    }

    const token = signToken(user._id);
    res.cookie('token', token, getCookieOptions());
    return res.redirect('/');
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).render('login', {
      title: 'Sign In',
      error: 'Could not sign you in right now. Please try again.',
      formData: { identifier: rawIdentifier },
    });
  }
});

router.post('/logout', (req, res) => {
  res.clearCookie('token', getClearCookieOptions());
  return res.redirect('/login');
});

module.exports = router;
