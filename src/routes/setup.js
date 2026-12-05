import { Router } from 'express';
import * as users from '../services/users.js';
import { flash } from '../lib/http.js';

export const setupRouter = Router();

/**
 * One-time setup: only available when no users exist.
 * Once an admin account is created, /setup locks and redirects to /login.
 */
setupRouter.get('/', async (req, res) => {
  if ((await users.count()) > 0) {
    return res.redirect('/login');
  }
  res.render('setup/index', { title: 'Setup', email: '' });
});

setupRouter.post('/', async (req, res) => {
  if ((await users.count()) > 0) {
    return res.redirect('/login');
  }

  const { email, password, confirmPassword } = req.body;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
    flash(req, 'error', 'Valid email required');
    return res.redirect('/setup');
  }
  if (!password || password.length < 8) {
    flash(req, 'error', 'Password must be at least 8 characters');
    return res.redirect('/setup');
  }
  if (password !== confirmPassword) {
    flash(req, 'error', 'Passwords do not match');
    return res.redirect('/setup');
  }

  try {
    await users.create({
      email: String(email).trim().toLowerCase(),
      name: 'Admin',
      role: 'admin',
      password,
    });
    // Lock setup: once an admin exists, redirect to /login instead of /setup.
    req.app.locals.setupRequired = false;
    flash(req, 'success', 'Admin account created. You can now log in.');
    res.redirect('/login');
  } catch (err) {
    flash(req, 'error', err.message || 'Setup failed');
    res.redirect('/setup');
  }
});
