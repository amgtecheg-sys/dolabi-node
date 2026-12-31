const fs = require('fs');
const path = require('path');
const express = require('express');

const ADMIN_MOUNT = '/admin';
const ROUTER_BASENAME_DEFAULT = 'basename:e=`/`';
const ROUTER_BASENAME_ADMIN = 'basename:e=`/admin`';

const rewriteAdminHtml = (html) =>
  html.replace(/\b(href|src)=(["'])\/(?!\/|admin(?:\/|$))/gi, `$1=$2${ADMIN_MOUNT}/`);

const rewriteAdminJs = (js) => {
  if (js.includes(ROUTER_BASENAME_ADMIN)) return js;
  if (js.includes(ROUTER_BASENAME_DEFAULT)) {
    return js.replace(ROUTER_BASENAME_DEFAULT, ROUTER_BASENAME_ADMIN);
  }
  return js;
};

const resolveAdminFile = (adminDist, requestPath) => {
  const relativePath = decodeURIComponent(requestPath).replace(/^\/+/, '');
  const resolvedRoot = path.resolve(adminDist);
  const resolvedFile = path.resolve(adminDist, relativePath);
  const relative = path.relative(resolvedRoot, resolvedFile);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolvedFile;
};

const mountAdminApp = (app, adminDist) => {
  const indexPath = path.join(adminDist, 'index.html');

  const sendAdminIndex = (_req, res) => {
    if (!fs.existsSync(indexPath)) {
      return res.status(404).json({ status: 'fail', message: 'Admin index.html not found' });
    }
    const html = rewriteAdminHtml(fs.readFileSync(indexPath, 'utf8'));
    res.set('Cache-Control', 'no-cache');
    return res.type('html').send(html);
  };

  app.get([ADMIN_MOUNT, `${ADMIN_MOUNT}/`], sendAdminIndex);

  app.get(`${ADMIN_MOUNT}/{*splat}`, (req, res, next) => {
    if (!req.path.endsWith('.js')) return next();

    const filePath = resolveAdminFile(adminDist, req.path.slice(ADMIN_MOUNT.length));
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return next();
    }

    const js = rewriteAdminJs(fs.readFileSync(filePath, 'utf8'));
    res.set('Cache-Control', 'no-cache');
    return res.type('application/javascript').send(js);
  });

  app.use(
    ADMIN_MOUNT,
    express.static(adminDist, {
      index: false,
      fallthrough: true,
    })
  );

  app.get([ADMIN_MOUNT, `${ADMIN_MOUNT}/{*splat}`], sendAdminIndex);
};

module.exports = {
  ADMIN_MOUNT,
  mountAdminApp,
  rewriteAdminHtml,
  rewriteAdminJs,
};
