const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const asyncHandler = require('../../../../src/utils/asyncHandler');
const APIError = require('../../../../src/utils/apiError');
const { googleLogin } = require('../../../../src/features/auth/controllers/authController');
const { getJwtSecret } = require('../../../../src/features/auth/models/authModels');
const { AdminAccount, ROLE_PERMISSIONS } = require('../../../../src/features/admin/models/adminModels');

const router = express.Router();

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const admin = await AdminAccount.findOne({ email: String(req.body.email || '').toLowerCase() }).select('+password');
    if (!admin || !(await admin.comparePassword(req.body.password || ''))) {
      throw new APIError('errors.invalidCredentials', 401);
    }
    const token = jwt.sign({ adminId: String(admin._id), tv: admin.tokenVersion, role: admin.role }, getJwtSecret(), {
      expiresIn: '12h',
    });
    res.status(200).json({
      status: 'success',
      data: { token, admin: { id: String(admin._id), email: admin.email, role: admin.role } },
    });
  })
);

router.post(
  '/bootstrap',
  asyncHandler(async (req, res) => {
    if (process.env.NODE_ENV === 'production' && process.env.ADMIN_BOOTSTRAP !== '1') {
      throw new APIError('errors.unauthorized', 403);
    }
    const count = await AdminAccount.countDocuments();
    if (count > 0) throw new APIError('errors.unauthorized', 403);
    const admin = await AdminAccount.create({
      email: req.body.email,
      password: await bcrypt.hash(req.body.password, 10),
      fullName: req.body.fullName || 'Super Admin',
      role: 'super_admin',
      permissions: ROLE_PERMISSIONS.super_admin,
    });
    res.status(201).json({ status: 'success', data: { id: String(admin._id), email: admin.email } });
  })
);

router.post('/google', googleLogin);

module.exports = router;
