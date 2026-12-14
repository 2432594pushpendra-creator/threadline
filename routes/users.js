const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Post = require('../models/Post');
const { isDatabaseConnected } = require('../config/db');
const { requireAuth } = require('../middleware/auth');
const {
  attachCommentsToPosts,
  resolveCommentErrorMessage,
  POSTS_PER_PAGE,
} = require('./posts');

const router = express.Router();

router.get('/settings/profile', requireAuth, (req, res) => {
  res.render('edit-profile', {
    title: 'Edit Profile',
    error: null,
    formData: {
      name: req.user.name,
      bio: req.user.bio || '',
    },
  });
});

router.post('/settings/profile', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('edit-profile', {
      title: 'Edit Profile',
      error: 'Database is not connected yet.',
      formData: {
        name: req.user.name,
        bio: req.user.bio || '',
      },
    });
  }

  const rawName = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const rawBio = typeof req.body.bio === 'string' ? req.body.bio.trim() : '';

  if (!rawName || rawName.length > 60) {
    return res.status(400).render('edit-profile', {
      title: 'Edit Profile',
      error: 'Display name must be between 1 and 60 characters.',
      formData: { name: rawName, bio: rawBio },
    });
  }

  if (rawBio.length > 200) {
    return res.status(400).render('edit-profile', {
      title: 'Edit Profile',
      error: 'Bio must be 200 characters or fewer.',
      formData: { name: rawName, bio: rawBio },
    });
  }

  try {
    req.user.name = rawName;
    req.user.bio = rawBio;
    await req.user.save();
    return res.redirect(`/u/${req.user.username}?updated=1`);
  } catch (error) {
    return next(error);
  }
});

router.get('/u/:username', async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Connect MongoDB Atlas in .env to view user profiles.',
    });
  }

  const username =
    typeof req.params.username === 'string' ? req.params.username.trim().toLowerCase() : '';

  if (!username) {
    return res.status(404).render('error', {
      title: 'User not found',
      statusCode: 404,
      message: 'That user profile does not exist.',
    });
  }

  try {
    // Never select email or password on public profiles
    const profileUser = await User.findOne({ username })
      .select('name username bio createdAt')
      .lean();

    if (!profileUser) {
      return res.status(404).render('error', {
        title: 'User not found',
        statusCode: 404,
        message: 'We could not find a user with that username.',
      });
    }

    const parsedPage = parseInt(typeof req.query.page === 'string' ? req.query.page : '1', 10);
    const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;

    const totalPosts = await Post.countDocuments({ author: profileUser._id });
    const totalPages = Math.max(1, Math.ceil(totalPosts / POSTS_PER_PAGE));
    const currentPage = Math.min(Math.max(1, page), totalPages);

    const rawPosts = await Post.find({ author: profileUser._id })
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * POSTS_PER_PAGE)
      .limit(POSTS_PER_PAGE)
      .populate('author', 'name username')
      .lean();

    const posts = await attachCommentsToPosts(rawPosts);

    const commentErrorPostId =
      typeof req.query.commentPost === 'string' && mongoose.Types.ObjectId.isValid(req.query.commentPost)
        ? req.query.commentPost
        : null;
    const commentErrorMessage = resolveCommentErrorMessage(req.query.commentError);

    return res.render('profile', {
      title: `${profileUser.name} (@${profileUser.username})`,
      profileUser,
      posts,
      totalPosts,
      currentPage,
      totalPages,
      updated: req.query.updated === '1',
      commentErrorPostId,
      commentErrorMessage,
      returnTo: req.originalUrl,
    });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
