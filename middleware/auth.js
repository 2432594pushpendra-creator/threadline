const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isDatabaseConnected } = require('../config/db');

let fallbackSecret = null;

function getJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
    return process.env.JWT_SECRET.trim();
  }

  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString('hex');
    console.warn('Warning: JWT_SECRET is not set. Using a temporary in-memory secret for this session.');
  }

  return fallbackSecret;
}

function signToken(userId) {
  return jwt.sign({ userId: String(userId) }, getJwtSecret(), {
    expiresIn: '7d',
  });
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  };
}

function getClearCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

function getInitials(nameOrUsername) {
  if (!nameOrUsername || typeof nameOrUsername !== 'string') {
    return '?';
  }
  const parts = nameOrUsername.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDate(date) {
  if (!date) return '';
  return new Date(date).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(date) {
  if (!date) return '';
  return new Date(date).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

async function attachUser(req, res, next) {
  req.user = null;
  res.locals.currentUser = null;
  res.locals.getInitials = getInitials;
  res.locals.formatDate = formatDate;
  res.locals.formatDateTime = formatDateTime;
  res.locals.dbConnected = isDatabaseConnected();

  const token = req.cookies && req.cookies.token;
  if (!token || !isDatabaseConnected()) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (!decoded || !decoded.userId) {
      res.clearCookie('token', getClearCookieOptions());
      return next();
    }

    const user = await User.findById(decoded.userId).select('name username bio createdAt');
    if (!user) {
      // User was deleted from the database while holding a valid token
      res.clearCookie('token', getClearCookieOptions());
      return next();
    }

    req.user = user;
    res.locals.currentUser = user;
    return next();
  } catch (error) {
    // Expired or tampered token — clear it quietly
    res.clearCookie('token', getClearCookieOptions());
    return next();
  }
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.redirect('/login');
  }
  return next();
}

function redirectIfAuth(req, res, next) {
  if (req.user) {
    return res.redirect('/');
  }
  return next();
}

function verifySameOrigin(req, res, next) {
  const mutatingMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
  if (!mutatingMethods.includes(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (!origin) {
    return next();
  }

  try {
    const originHost = new URL(origin).host;
    const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (expectedHost && originHost !== expectedHost) {
      return res.status(403).render('error', {
        title: 'Request blocked',
        statusCode: 403,
        message: 'This form submission came from an unrecognized origin.',
      });
    }
  } catch (error) {
    return res.status(403).render('error', {
      title: 'Request blocked',
      statusCode: 403,
      message: 'This request could not be verified.',
    });
  }

  return next();
}

module.exports = {
  signToken,
  getCookieOptions,
  getClearCookieOptions,
  attachUser,
  requireAuth,
  redirectIfAuth,
  verifySameOrigin,
};
