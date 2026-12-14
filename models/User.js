const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Display name is required.'],
      trim: true,
      minlength: [1, 'Display name cannot be empty.'],
      maxlength: [60, 'Display name must be 60 characters or fewer.'],
    },
    username: {
      type: String,
      required: [true, 'Username is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters.'],
      maxlength: [30, 'Username must be 30 characters or fewer.'],
      match: [/^[a-z0-9_]+$/, 'Username can only use letters, numbers, and underscores.'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address.'],
    },
    password: {
      type: String,
      required: [true, 'Password is required.'],
      minlength: [6, 'Password must be at least 6 characters.'],
      select: false,
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Bio must be 200 characters or fewer.'],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('User', userSchema);
