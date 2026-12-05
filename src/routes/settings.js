import { Router } from 'express';
import * as settings from '../services/settings.js';
import { flash } from '../lib/http.js';

export const settingsRouter = Router();

settingsRouter.get('/', async (req, res) => {
  const all = await settings.getAll();
  res.render('settings/index', { title: 'Settings', settings: all });
});

settingsRouter.post('/', async (req, res) => {
  const { brandName, brandLogoUrl, brandPrimaryColor } = req.body;
  try {
    if (brandName !== undefined) await settings.set('brandName', String(brandName || '').trim() || 'Adtrakr');
    if (brandLogoUrl !== undefined) await settings.set('brandLogoUrl', String(brandLogoUrl || '').trim());
    if (brandPrimaryColor !== undefined) await settings.set('brandPrimaryColor', String(brandPrimaryColor || '#38bdf8').trim());
    flash(req, 'success', 'Brand settings updated');
  } catch (err) {
    flash(req, 'error', err.message);
  }
  res.redirect('/settings');
});
