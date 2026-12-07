const {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUSES,
  sanitizeString,
  optionalString,
  optionalDecimal,
} = require('../utils/sanitize');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MOBILE_REGEX = /^\+?[0-9\s\-()]{10,18}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizeMobile(raw) {
  return String(raw || '').trim().replace(/\s+/g, ' ');
}

function countDigits(value) {
  return String(value || '').replace(/\D/g, '').length;
}

function isValidDateString(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return false;
  return date.toISOString().slice(0, 10) === dateStr;
}

function validateRegister(body) {
  const errors = [];
  const fullName = sanitizeString(body.full_name || body.fullName);
  const email = sanitizeString(body.email)?.toLowerCase() || '';
  const mobile = normalizeMobile(body.mobile);
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof (body.confirm_password ?? body.confirmPassword) === 'string'
    ? (body.confirm_password ?? body.confirmPassword)
    : '';

  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    errors.push('Full name must be between 2 and 120 characters.');
  }
  if (!email || !EMAIL_REGEX.test(email) || email.length > 150) {
    errors.push('Please provide a valid email address.');
  }
  const digits = countDigits(mobile);
  if (!MOBILE_REGEX.test(mobile) || digits < 10 || digits > 15) {
    errors.push('Please provide a valid mobile number (10 to 15 digits).');
  }
  if (!PASSWORD_REGEX.test(password)) {
    errors.push('Password must be 8-72 characters and include uppercase, lowercase, and a digit.');
  }
  if (password !== confirmPassword) {
    errors.push('Password and confirm password do not match.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      full_name: fullName,
      email,
      mobile: sanitizeString(mobile),
      password,
    },
  };
}

function validateLogin(body) {
  const errors = [];
  const email = sanitizeString(body.email)?.toLowerCase() || '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid email address.');
  }
  if (!password) {
    errors.push('Password is required.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { email, password },
  };
}

function validateProfileUpdate(body) {
  const errors = [];
  const fullName = sanitizeString(body.full_name || body.fullName);
  const mobile = normalizeMobile(body.mobile);
  const address = optionalString(body.address);

  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    errors.push('Full name must be between 2 and 120 characters.');
  }
  const digits = countDigits(mobile);
  if (!MOBILE_REGEX.test(mobile) || digits < 10 || digits > 15) {
    errors.push('Please provide a valid mobile number (10 to 15 digits).');
  }
  if (address && address.length > 255) {
    errors.push('Address must be 255 characters or fewer.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      full_name: fullName,
      mobile: sanitizeString(mobile),
      address,
    },
  };
}

function validateChangePassword(body) {
  const errors = [];
  const currentPassword = typeof (body.current_password ?? body.currentPassword) === 'string'
    ? (body.current_password ?? body.currentPassword)
    : '';
  const newPassword = typeof (body.new_password ?? body.newPassword) === 'string'
    ? (body.new_password ?? body.newPassword)
    : '';
  const confirmPassword = typeof (body.confirm_password ?? body.confirmPassword) === 'string'
    ? (body.confirm_password ?? body.confirmPassword)
    : '';

  if (!currentPassword) {
    errors.push('Current password is required.');
  }
  if (!PASSWORD_REGEX.test(newPassword)) {
    errors.push('New password must be 8-72 characters and include uppercase, lowercase, and a digit.');
  }
  if (newPassword !== confirmPassword) {
    errors.push('New password and confirmation do not match.');
  }
  if (currentPassword && newPassword && currentPassword === newPassword) {
    errors.push('New password must be different from your current password.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { currentPassword, newPassword },
  };
}

function validateComplaintInput(body) {
  const errors = [];
  const title = sanitizeString(body.title);
  const category = sanitizeString(body.category);
  const description = sanitizeString(body.description);
  const incidentDateRaw = sanitizeString(body.incident_date ?? body.incidentDate);
  const location = optionalString(body.location);
  const financialLoss = optionalDecimal(body.financial_loss ?? body.financialLoss);
  const transactionId = optionalString(body.transaction_id ?? body.transactionId);
  const suspectName = optionalString(body.suspect_name ?? body.suspectName);
  const suspectContact = optionalString(body.suspect_contact ?? body.suspectContact);

  if (!title || title.length < 5 || title.length > 200) {
    errors.push('Complaint title must be between 5 and 200 characters.');
  }
  if (!category || !COMPLAINT_CATEGORIES.includes(category)) {
    errors.push('Please select a valid cybercrime category.');
  }
  if (!description || description.length < 20) {
    errors.push('Detailed description must be at least 20 characters.');
  }
  if (!incidentDateRaw || !isValidDateString(incidentDateRaw)) {
    errors.push('Please provide a valid incident date (YYYY-MM-DD).');
  } else {
    const todayStr = new Date().toISOString().slice(0, 10);
    if (incidentDateRaw > todayStr) {
      errors.push('Incident date cannot be in the future.');
    }
  }
  if (location && location.length > 255) {
    errors.push('Incident location must be 255 characters or fewer.');
  }
  if (Number.isNaN(financialLoss)) {
    errors.push('Financial loss must be a valid non-negative number.');
  }
  if (transactionId && transactionId.length > 120) {
    errors.push('Transaction ID must be 120 characters or fewer.');
  }
  if (suspectName && suspectName.length > 120) {
    errors.push('Suspect name must be 120 characters or fewer.');
  }
  if (suspectContact && suspectContact.length > 150) {
    errors.push('Suspect contact information must be 150 characters or fewer.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      title,
      category,
      description,
      incident_date: incidentDateRaw,
      location,
      financial_loss: financialLoss,
      transaction_id: transactionId,
      suspect_name: suspectName,
      suspect_contact: suspectContact,
    },
  };
}

function validateStatusUpdate(body) {
  const errors = [];
  const status = sanitizeString(body.status);
  const remarks = sanitizeString(body.remarks);

  if (!status || !COMPLAINT_STATUSES.includes(status)) {
    errors.push(`Invalid status. Allowed values: ${COMPLAINT_STATUSES.join(', ')}.`);
  }
  if (!remarks || remarks.length < 3) {
    errors.push('Official remarks are required (minimum 3 characters).');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: { status, remarks },
  };
}

function validateOfficerCreate(body) {
  const errors = [];
  const fullName = sanitizeString(body.full_name || body.fullName);
  const email = sanitizeString(body.email)?.toLowerCase() || '';
  const mobile = normalizeMobile(body.mobile);
  const password = typeof body.password === 'string' ? body.password : '';
  const badgeNumber = optionalString(body.badge_number ?? body.badgeNumber);
  const department = optionalString(body.department) || 'Cyber Crime Investigation Unit';
  const designation = optionalString(body.designation) || 'Cyber Crime Officer';
  const specialization = optionalString(body.specialization);
  const jurisdiction = optionalString(body.jurisdiction);

  if (!fullName || fullName.length < 2 || fullName.length > 120) {
    errors.push('Officer full name must be between 2 and 120 characters.');
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    errors.push('Please provide a valid officer email address.');
  }
  const digits = countDigits(mobile);
  if (!MOBILE_REGEX.test(mobile) || digits < 10 || digits > 15) {
    errors.push('Please provide a valid mobile number (10 to 15 digits).');
  }
  if (!PASSWORD_REGEX.test(password)) {
    errors.push('Officer password must be 8-72 characters with uppercase, lowercase, and a digit.');
  }
  if (badgeNumber && badgeNumber.length > 50) {
    errors.push('Badge number must be 50 characters or fewer.');
  }

  return {
    isValid: errors.length === 0,
    errors,
    data: {
      full_name: fullName,
      email,
      mobile: sanitizeString(mobile),
      password,
      badge_number: badgeNumber,
      department,
      designation,
      specialization,
      jurisdiction,
    },
  };
}

module.exports = {
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateChangePassword,
  validateComplaintInput,
  validateStatusUpdate,
  validateOfficerCreate,
};
