// Import Express and the Auth0 OIDC middleware
const express = require('express');
const { auth, requiresAuth } = require('express-openid-connect');
require('dotenv').config();

const app = express();

// Configure Auth0 connection using your .env values
const config = {
  authRequired: false,
  auth0Logout: true,
  secret: process.env.SECRET,
  baseURL: process.env.BASE_URL,
  clientID: process.env.CLIENT_ID,
  issuerBaseURL: process.env.ISSUER_BASE_URL,
};

// Attach the OIDC middleware to Express
app.use(auth(config));

// Public homepage - shows login/logout based on auth state
app.get('/', (req, res) => {
  if (req.oidc.isAuthenticated()) {
    res.send(`
      <h1>Zero Trust Demo</h1>
      <p>Hello, ${req.oidc.user.name}!</p>
      <p><a href="/profile">View Profile</a></p>
      <p><a href="/logout">Logout</a></p>
    `);
  } else {
    res.send(`
      <h1>Zero Trust Demo</h1>
      <p>You are not logged in.</p>
      <p><a href="/login">Log in</a></p>
    `);
  }
});

// Protected profile page - requires authentication
app.get('/profile', requiresAuth(), (req, res) => {
  res.send(`
    <h1>Profile</h1>
    <p>Name: ${req.oidc.user.name}</p>
    <p>Email: ${req.oidc.user.email}</p>
    <p><a href="/">Home</a></p>
    <p><a href="/logout">Logout</a></p>
  `);
});

// Start the server
const port = 3000;
app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});