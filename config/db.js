const mongoose = require('mongoose');

let hasConnected = false;

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri || !uri.trim()) {
    console.warn('MONGODB_URI is not set. Add it to your .env file to connect to MongoDB Atlas.');
    return false;
  }

  try {
    await mongoose.connect(uri.trim());
    hasConnected = true;
    console.log('Connected to MongoDB');
    return true;
  } catch (error) {
    hasConnected = false;
    console.error('Could not connect to MongoDB:', error.message);
    return false;
  }
}

function isDatabaseConnected() {
  return hasConnected && mongoose.connection.readyState === 1;
}

module.exports = { connectDB, isDatabaseConnected };
