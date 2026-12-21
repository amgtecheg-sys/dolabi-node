const fs = require('fs');
const path = require('path');
const express = require('express');

const projectRoot = path.join(__dirname, '../..');

const loadRoute = (relativePath) => {
  const filePath = path.join(projectRoot, relativePath);
  if (!fs.existsSync(filePath)) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn(`Skipped missing module: ${relativePath}`);
    }
    return express.Router();
  }

  try {
    return require(filePath);
  } catch (err) {
    if (err.code === 'MODULE_NOT_FOUND') {
      if (process.env.NODE_ENV !== 'test') {
        console.warn(`Skipped module with a missing dependency: ${relativePath}`);
      }
      return express.Router();
    }
    throw err;
  }
};

module.exports = loadRoute;
