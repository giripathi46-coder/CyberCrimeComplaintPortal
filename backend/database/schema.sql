-- ============================================================================
-- Cyber Crime Complaint Portal - MySQL 8.0 Database Schema
-- Database: cyber_crime_portal
-- ============================================================================

CREATE DATABASE IF NOT EXISTS cyber_crime_portal
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cyber_crime_portal;

-- ----------------------------------------------------------------------------
-- 1. Users Table (Citizens, Cyber Crime Officers, Administrators)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('citizen', 'officer', 'admin') NOT NULL DEFAULT 'citizen',
  address VARCHAR(255) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role),
  KEY idx_users_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Officers Table (Extended Profile for Cyber Crime Officers)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS officers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  badge_number VARCHAR(50) NOT NULL,
  department VARCHAR(120) NOT NULL DEFAULT 'Cyber Crime Investigation Unit',
  designation VARCHAR(100) NOT NULL DEFAULT 'Cyber Crime Officer',
  specialization VARCHAR(150) NULL,
  jurisdiction VARCHAR(120) NULL,
  status ENUM('active', 'on_leave', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_officers_user_id (user_id),
  UNIQUE KEY uq_officers_badge_number (badge_number),
  KEY idx_officers_status (status),
  CONSTRAINT fk_officers_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Complaints Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
  complaint_id VARCHAR(20) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  category ENUM(
    'Online Financial Fraud',
    'UPI Fraud',
    'Credit/Debit Card Fraud',
    'Phishing',
    'Social Media Fraud',
    'Identity Theft',
    'Cyber Bullying',
    'Hacking',
    'Email Fraud',
    'Job Scam',
    'Investment Scam',
    'Other Cyber Crimes'
  ) NOT NULL,
  description TEXT NOT NULL,
  incident_date DATE NOT NULL,
  status ENUM(
    'Submitted',
    'Pending',
    'Under Review',
    'Investigation',
    'Resolved',
    'Closed'
  ) NOT NULL DEFAULT 'Submitted',
  location VARCHAR(255) NULL,
  financial_loss DECIMAL(15, 2) NULL,
  transaction_id VARCHAR(120) NULL,
  suspect_name VARCHAR(120) NULL,
  suspect_contact VARCHAR(150) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (complaint_id),
  KEY idx_complaints_user_id (user_id),
  KEY idx_complaints_status (status),
  KEY idx_complaints_category (category),
  KEY idx_complaints_incident_date (incident_date),
  KEY idx_complaints_created_at (created_at),
  CONSTRAINT fk_complaints_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Complaint Updates Table (Chronological Status & Investigation Remarks)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_updates (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  complaint_id VARCHAR(20) NOT NULL,
  updated_by INT UNSIGNED NOT NULL,
  status ENUM(
    'Submitted',
    'Pending',
    'Under Review',
    'Investigation',
    'Resolved',
    'Closed'
  ) NOT NULL,
  remarks TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_updates_complaint_id (complaint_id),
  KEY idx_updates_created_at (created_at),
  CONSTRAINT fk_updates_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_updates_user
    FOREIGN KEY (updated_by) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Evidence Table (Supporting Files & Chain-of-Custody Checksums)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS evidence (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  complaint_id VARCHAR(20) NOT NULL,
  uploaded_by INT UNSIGNED NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  sha256_hash CHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_evidence_complaint_id (complaint_id),
  CONSTRAINT fk_evidence_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_evidence_user
    FOREIGN KEY (uploaded_by) REFERENCES users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. Complaint Assignments Table (Officer Assignment History)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_assignments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  complaint_id VARCHAR(20) NOT NULL,
  officer_id INT UNSIGNED NOT NULL,
  assigned_by INT UNSIGNED NOT NULL,
  notes TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_assignments_complaint_active (complaint_id, is_active),
  KEY idx_assignments_officer_active (officer_id, is_active),
  CONSTRAINT fk_assignments_complaint
    FOREIGN KEY (complaint_id) REFERENCES complaints(complaint_id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assignments_officer
    FOREIGN KEY (officer_id) REFERENCES officers(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_assignments_assigned_by
    FOREIGN KEY (assigned_by) REFERENCES users(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
