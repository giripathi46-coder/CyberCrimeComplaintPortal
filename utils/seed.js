require('dotenv').config();
const bcrypt = require('bcryptjs');
const { withTransaction, pool } = require('../config/db');
const userModel = require('../models/userModel');
const officerModel = require('../models/officerModel');
const complaintModel = require('../models/complaintModel');
const complaintUpdateModel = require('../models/complaintUpdateModel');
const assignmentModel = require('../models/assignmentModel');

async function ensureUser({ full_name, email, mobile, password, role, address = null }, conn) {
  const existing = await userModel.findByEmail(email, conn);
  if (existing) {
    return existing.id;
  }
  const password_hash = await bcrypt.hash(password, 12);
  return userModel.createUser({ full_name, email, mobile, password_hash, role, address }, conn);
}

async function runSeed() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@cyberportal.gov';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@12345';

  const officer1Email = process.env.SEED_OFFICER_EMAIL || 'officer@cyberportal.gov';
  const officer1Password = process.env.SEED_OFFICER_PASSWORD || 'Officer@12345';

  const officer2Email = 'officer2@cyberportal.gov';
  const citizenEmail = process.env.SEED_CITIZEN_EMAIL || 'citizen@cyberportal.gov';
  const citizenPassword = process.env.SEED_CITIZEN_PASSWORD || 'Citizen@12345';

  await withTransaction(async (conn) => {
    const adminId = await ensureUser(
      {
        full_name: 'Vikramaditya Rao (Chief Admin)',
        email: adminEmail,
        mobile: '9800000001',
        password: adminPassword,
        role: 'admin',
        address: 'National Cyber Crime Coordination Centre, New Delhi',
      },
      conn
    );

    const officer1UserId = await ensureUser(
      {
        full_name: 'Inspector Ananya Sharma',
        email: officer1Email,
        mobile: '9800000002',
        password: officer1Password,
        role: 'officer',
        address: 'Cyber Forensics Wing, Bengaluru',
      },
      conn
    );

    const existingOfficer1 = await officerModel.findOfficerByUserId(officer1UserId, conn);
    let officer1Id = existingOfficer1?.id;
    if (!officer1Id) {
      officer1Id = await officerModel.createOfficer(
        {
          user_id: officer1UserId,
          badge_number: 'CCO-1042',
          department: 'Financial Cyber Forensics Unit',
          designation: 'Senior Cyber Crime Inspector',
          specialization: 'UPI & Banking Fraud',
          jurisdiction: 'South Zone',
          status: 'active',
        },
        conn
      );
    }

    const officer2UserId = await ensureUser(
      {
        full_name: 'Sub-Inspector Arjun Nair',
        email: officer2Email,
        mobile: '9800000003',
        password: officer1Password,
        role: 'officer',
        address: 'Digital Threat Intelligence Cell, Mumbai',
      },
      conn
    );

    const existingOfficer2 = await officerModel.findOfficerByUserId(officer2UserId, conn);
    if (!existingOfficer2) {
      await officerModel.createOfficer(
        {
          user_id: officer2UserId,
          badge_number: 'CCO-1089',
          department: 'Social Media & Identity Cell',
          designation: 'Cyber Crime Investigation Officer',
          specialization: 'Phishing & Identity Theft',
          jurisdiction: 'West Zone',
          status: 'active',
        },
        conn
      );
    }

    const citizenId = await ensureUser(
      {
        full_name: 'Rohan Deshmukh',
        email: citizenEmail,
        mobile: '9876543210',
        password: citizenPassword,
        role: 'citizen',
        address: '42 MG Road, Pune, Maharashtra',
      },
      conn
    );

    const sampleId1 = 'CC90123451';
    if (!(await complaintModel.existsByComplaintId(sampleId1, conn))) {
      await complaintModel.createComplaint(
        {
          complaint_id: sampleId1,
          user_id: citizenId,
          title: 'Unauthorized UPI Debit via Fake Electricity Bill Link',
          category: 'UPI Fraud',
          description:
            'Received an SMS claiming electricity disconnection tonight. Clicked the link and entered UPI PIN to verify Rs. 10, after which Rs. 48,500 was debited from my bank account.',
          incident_date: '2026-11-18',
          status: 'Investigation',
          location: 'Pune, Maharashtra',
          financial_loss: 48500.0,
          transaction_id: 'UPI432198765432',
          suspect_name: 'Unknown Caller (claimed MSEB Desk)',
          suspect_contact: '+91 9123456780',
        },
        conn
      );

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: sampleId1,
          updated_by: citizenId,
          status: 'Submitted',
          remarks: 'Complaint filed by citizen and logged in the Cyber Crime Portal.',
        },
        conn
      );

      await assignmentModel.assignOfficer(
        {
          complaint_id: sampleId1,
          officer_id: officer1Id,
          assigned_by: adminId,
          notes: 'Priority financial fraud case assigned for NPCI trace.',
        },
        conn
      );

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: sampleId1,
          updated_by: adminId,
          status: 'Under Review',
          remarks: 'Assigned to Inspector Ananya Sharma (CCO-1042) for review.',
        },
        conn
      );

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: sampleId1,
          updated_by: officer1UserId,
          status: 'Investigation',
          remarks: 'NPCI & beneficiary bank freeze request initiated for transaction UPI432198765432.',
        },
        conn
      );
    }

    const sampleId2 = 'CC90123452';
    if (!(await complaintModel.existsByComplaintId(sampleId2, conn))) {
      await complaintModel.createComplaint(
        {
          complaint_id: sampleId2,
          user_id: citizenId,
          title: 'Phishing Email Impersonating Tax Refund Portal',
          category: 'Phishing',
          description:
            'Received a spoofed income tax refund email directing to a lookalike login page asking for Aadhaar and netbanking credentials.',
          incident_date: '2026-11-24',
          status: 'Submitted',
          location: 'Pune, Maharashtra',
          financial_loss: 0.0,
          transaction_id: null,
          suspect_name: null,
          suspect_contact: 'refund-verify@tax-in-support.example',
        },
        conn
      );

      await complaintUpdateModel.addUpdate(
        {
          complaint_id: sampleId2,
          updated_by: citizenId,
          status: 'Submitted',
          remarks: 'Complaint filed by citizen and logged in the Cyber Crime Portal.',
        },
        conn
      );
    }
  });

  console.log('Seed completed successfully.');
  console.log(`Admin:   ${adminEmail}`);
  console.log(`Officer: ${officer1Email}`);
  console.log(`Citizen: ${citizenEmail}`);
}

runSeed()
  .then(() => pool.end())
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
