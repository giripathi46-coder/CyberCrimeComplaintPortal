const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');
const complaintModel = require('../models/complaintModel');
const { getJwtSecret } = require('../middleware/auth');
const {
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateChangePassword,
} = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

function formatSafeUser(user) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    mobile: user.mobile,
    role: user.role,
    address: user.address || null,
    is_active: Boolean(user.is_active),
    officer_id: user.officer_id || null,
    badge_number: user.badge_number || null,
    department: user.department || null,
    designation: user.designation || null,
    specialization: user.specialization || null,
    jurisdiction: user.jurisdiction || null,
    officer_status: user.officer_status || null,
    created_at: user.created_at,
  };
}

async function register(req, res, next) {
  try {
    const validation = validateRegister(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const { full_name, email, mobile, password } = validation.data;
    const existing = await userModel.findByEmail(email);
    if (existing) {
      throw new AppError('An account with this email address already exists.', 409);
    }

    const password_hash = await bcrypt.hash(password, 12);
    const userId = await userModel.createUser({
      full_name,
      email,
      mobile,
      password_hash,
      role: 'citizen',
    });

    const createdUser = await userModel.findById(userId);
    const token = signToken(createdUser);

    return res.status(201).json({
      success: true,
      message: 'Citizen account registered successfully.',
      data: {
        token,
        user: formatSafeUser(createdUser),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const validation = validateLogin(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const { email, password } = validation.data;
    const userRow = await userModel.findByEmail(email);

    if (!userRow) {
      throw new AppError('Invalid email or password.', 401);
    }

    if (!userRow.is_active) {
      throw new AppError('This account is deactivated. Please contact the administrator.', 403);
    }

    const passwordMatches = await bcrypt.compare(password, userRow.password_hash);
    if (!passwordMatches) {
      throw new AppError('Invalid email or password.', 401);
    }

    const fullUser = await userModel.findById(userRow.id);
    const token = signToken(fullUser);

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: formatSafeUser(fullUser),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const user = await userModel.findById(req.user.id);
    if (!user) {
      throw new AppError('User profile not found.', 404);
    }

    let stats = null;
    if (user.role === 'citizen') {
      stats = await complaintModel.getStatsForUser(user.id);
    } else if (user.role === 'officer' && user.officer_id) {
      stats = await complaintModel.getStatsForOfficer(user.officer_id);
    }

    return res.status(200).json({
      success: true,
      data: {
        user: formatSafeUser(user),
        stats,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const validation = validateProfileUpdate(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const updatedUser = await userModel.updateProfile(req.user.id, validation.data);
    return res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        user: formatSafeUser(updatedUser),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const validation = validateChangePassword(req.body);
    if (!validation.isValid) {
      throw new AppError(validation.errors[0], 400, validation.errors);
    }

    const authUser = await userModel.findAuthById(req.user.id);
    if (!authUser) {
      throw new AppError('User not found.', 404);
    }

    const matches = await bcrypt.compare(validation.data.currentPassword, authUser.password_hash);
    if (!matches) {
      throw new AppError('Current password is incorrect.', 400);
    }

    const newHash = await bcrypt.hash(validation.data.newPassword, 12);
    await userModel.updatePassword(req.user.id, newHash);

    return res.status(200).json({
      success: true,
      message: 'Password changed successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
};
