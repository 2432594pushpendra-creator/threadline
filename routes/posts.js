const express = require('express');
const mongoose = require('mongoose');
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const User = require('../models/User');
const { isDatabaseConnected } = require('../config/db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const POSTS_PER_PAGE = 10;

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSafeRedirectPath(rawPath, fallback = '/') {
  if (typeof rawPath !== 'string') return fallback;
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

function resolveCommentErrorMessage(code) {
  if (code === 'empty') return 'Comment cannot be empty.';
  if (code === 'too_long') return 'Comment must be 300 characters or fewer.';
  return null;
}

async function attachCommentsToPosts(posts) {
  if (!posts || posts.length === 0) return [];

  const postIds = posts.map((post) => post._id);
  const comments = await Comment.find({ post: { $in: postIds } })
    .sort({ createdAt: 1 })
    .populate('author', 'name username')
    .lean();

  const commentsByPostId = new Map();
  for (const comment of comments) {
    const key = String(comment.post);
    if (!commentsByPostId.has(key)) {
      commentsByPostId.set(key, []);
    }
    commentsByPostId.get(key).push(comment);
  }

  return posts.map((post) => ({
    ...post,
    comments: commentsByPostId.get(String(post._id)) || [],
  }));
}

async function buildFeedViewData({ search = '', page = 1 } = {}) {
  if (!isDatabaseConnected()) {
    return {
      posts: [],
      totalPosts: 0,
      currentPage: 1,
      totalPages: 1,
      search,
    };
  }

  let filter = {};
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const matchingUsers = await User.find({
      $or: [{ name: regex }, { username: regex }],
    })
      .select('_id')
      .lean();

    const matchingUserIds = matchingUsers.map((u) => u._id);
    filter = {
      $or: [{ content: regex }, { author: { $in: matchingUserIds } }],
    };
  }

  const totalPosts = await Post.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(totalPosts / POSTS_PER_PAGE));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  const rawPosts = await Post.find(filter)
    .sort({ createdAt: -1 })
    .skip((currentPage - 1) * POSTS_PER_PAGE)
    .limit(POSTS_PER_PAGE)
    .populate('author', 'name username')
    .lean();

  const posts = await attachCommentsToPosts(rawPosts);

  return {
    posts,
    totalPosts,
    currentPage,
    totalPages,
    search,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const rawSearch = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const parsedPage = parseInt(typeof req.query.page === 'string' ? req.query.page : '1', 10);
    const page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;

    const commentErrorPostId =
      typeof req.query.commentPost === 'string' && mongoose.Types.ObjectId.isValid(req.query.commentPost)
        ? req.query.commentPost
        : null;
    const commentErrorMessage = resolveCommentErrorMessage(req.query.commentError);

    const feedData = await buildFeedViewData({ search: rawSearch, page });

    return res.render('feed', {
      title: rawSearch ? `Search: ${rawSearch}` : 'Feed',
      ...feedData,
      postError: null,
      draftContent: '',
      commentErrorPostId,
      commentErrorMessage,
      returnTo: req.originalUrl,
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/posts', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Connect MongoDB Atlas in .env before creating posts.',
    });
  }

  const rawInput = typeof req.body.content === 'string' ? req.body.content : '';
  const content = rawInput.trim();

  if (!content || content.length > 500) {
    try {
      const feedData = await buildFeedViewData({ search: '', page: 1 });
      return res.status(400).render('feed', {
        title: 'Feed',
        ...feedData,
        postError: !content
          ? 'Please write something before publishing.'
          : 'Posts must be 500 characters or fewer.',
        draftContent: rawInput,
        commentErrorPostId: null,
        commentErrorMessage: null,
        returnTo: '/',
      });
    } catch (error) {
      return next(error);
    }
  }

  try {
    await Post.create({
      content,
      author: req.user._id,
    });
    return res.redirect('/');
  } catch (error) {
    return next(error);
  }
});

router.get('/posts/:id/edit', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Database is not connected yet.',
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Post not found',
      statusCode: 404,
      message: 'We could not find that post.',
    });
  }

  try {
    const post = await Post.findById(req.params.id).lean();
    if (!post) {
      return res.status(404).render('error', {
        title: 'Post not found',
        statusCode: 404,
        message: 'We could not find that post.',
      });
    }

    if (!post.author.equals(req.user._id)) {
      return res.status(403).render('error', {
        title: 'Access denied',
        statusCode: 403,
        message: 'Only the author of this post can edit it.',
      });
    }

    return res.render('edit-post', {
      title: 'Edit Post',
      post,
      content: post.content,
      error: null,
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/posts/:id/edit', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Database is not connected yet.',
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Post not found',
      statusCode: 404,
      message: 'We could not find that post.',
    });
  }

  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).render('error', {
        title: 'Post not found',
        statusCode: 404,
        message: 'We could not find that post.',
      });
    }

    if (!post.author.equals(req.user._id)) {
      return res.status(403).render('error', {
        title: 'Access denied',
        statusCode: 403,
        message: 'Only the author of this post can update it.',
      });
    }

    const rawInput = typeof req.body.content === 'string' ? req.body.content : '';
    const content = rawInput.trim();

    if (!content || content.length > 500) {
      return res.status(400).render('edit-post', {
        title: 'Edit Post',
        post,
        content: rawInput,
        error: !content
          ? 'Post content cannot be empty.'
          : 'Posts must be 500 characters or fewer.',
      });
    }

    post.content = content;
    await post.save();
    return res.redirect('/');
  } catch (error) {
    return next(error);
  }
});

router.post('/posts/:id/delete', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Database is not connected yet.',
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Post not found',
      statusCode: 404,
      message: 'We could not find that post.',
    });
  }

  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).render('error', {
        title: 'Post not found',
        statusCode: 404,
        message: 'We could not find that post.',
      });
    }

    if (!post.author.equals(req.user._id)) {
      return res.status(403).render('error', {
        title: 'Access denied',
        statusCode: 403,
        message: 'Only the author of this post can delete it.',
      });
    }

    await Comment.deleteMany({ post: post._id });
    await post.deleteOne();

    const redirectTo = getSafeRedirectPath(req.body.redirectTo, '/');
    return res.redirect(redirectTo);
  } catch (error) {
    return next(error);
  }
});

router.post('/posts/:id/comments', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Database is not connected yet.',
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Post not found',
      statusCode: 404,
      message: 'We could not find that post.',
    });
  }

  try {
    const post = await Post.findById(req.params.id).select('_id').lean();
    if (!post) {
      return res.status(404).render('error', {
        title: 'Post not found',
        statusCode: 404,
        message: 'We could not find that post.',
      });
    }

    const rawInput = typeof req.body.content === 'string' ? req.body.content : '';
    const content = rawInput.trim();
    const redirectBase = getSafeRedirectPath(req.body.redirectTo, '/');
    const cleanRedirectPath = redirectBase.split('#')[0];

    if (!content || content.length > 300) {
      const errorCode = !content ? 'empty' : 'too_long';
      const url = new URL(cleanRedirectPath, 'http://localhost');
      url.searchParams.set('commentError', errorCode);
      url.searchParams.set('commentPost', String(post._id));
      return res.redirect(`${url.pathname}${url.search}#post-${post._id}`);
    }

    await Comment.create({
      content,
      post: post._id,
      author: req.user._id,
    });

    const url = new URL(cleanRedirectPath, 'http://localhost');
    url.searchParams.delete('commentError');
    url.searchParams.delete('commentPost');
    return res.redirect(`${url.pathname}${url.search}#post-${post._id}`);
  } catch (error) {
    return next(error);
  }
});

router.post('/comments/:id/delete', requireAuth, async (req, res, next) => {
  if (!isDatabaseConnected()) {
    return res.status(503).render('error', {
      title: 'Database unavailable',
      statusCode: 503,
      message: 'Database is not connected yet.',
    });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).render('error', {
      title: 'Comment not found',
      statusCode: 404,
      message: 'We could not find that comment.',
    });
  }

  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return res.status(404).render('error', {
        title: 'Comment not found',
        statusCode: 404,
        message: 'We could not find that comment.',
      });
    }

    if (!comment.author.equals(req.user._id)) {
      return res.status(403).render('error', {
        title: 'Access denied',
        statusCode: 403,
        message: 'Only the author of this comment can delete it.',
      });
    }

    const postId = comment.post;
    await comment.deleteOne();

    const redirectBase = getSafeRedirectPath(req.body.redirectTo, '/').split('#')[0];
    return res.redirect(`${redirectBase}#post-${postId}`);
  } catch (error) {
    return next(error);
  }
});

module.exports = {
  router,
  attachCommentsToPosts,
  resolveCommentErrorMessage,
  POSTS_PER_PAGE,
};
