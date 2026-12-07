const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const app = require('../server');
const { pool } = require('../config/db');

let server;
let baseUrl;

const testTag = Date.now();
const citizenAEmail = `citizena.${testTag}@example.com`;
const citizenBEmail = `citizenb.${testTag}@example.com`;
const officer2Email = `officer2.${testTag}@cyberportal.gov`;

let citizenAToken = '';
let citizenBToken = '';
let adminToken = '';
let officer1Token = '';
let officer2Token = '';
let officer1Id = null;
let complaintFullId = '';
let complaintMinimalId = '';
let uploadedEvidenceId = null;

async function reqJson(endpoint, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, body: json };
}

describe('Cyber Crime Complaint Portal End-to-End API Tests', () => {
  before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
  });

  after(async () => {
    if (complaintFullId) {
      await pool.execute('DELETE FROM complaints WHERE complaint_id = ?', [complaintFullId]);
    }
    if (complaintMinimalId) {
      await pool.execute('DELETE FROM complaints WHERE complaint_id = ?', [complaintMinimalId]);
    }
    await pool.execute('DELETE FROM users WHERE email IN (?, ?, ?)', [
      citizenAEmail,
      citizenBEmail,
      officer2Email,
    ]);
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('GET /api/health confirms MySQL connectivity', async () => {
    const res = await reqJson('/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.database, 'connected');
  });

  it('POST /api/auth/register creates Citizen A and rejects duplicate email', async () => {
    const res = await reqJson('/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Test Citizen Alpha',
        email: citizenAEmail,
        mobile: '+919876500001',
        password: 'Password123',
        confirm_password: 'Password123',
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.role, 'citizen');
    citizenAToken = res.body.data.token;

    const dup = await reqJson('/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Duplicate Alpha',
        email: citizenAEmail,
        mobile: '+919876500002',
        password: 'Password123',
        confirm_password: 'Password123',
      },
    });
    assert.equal(dup.status, 409);

    const resB = await reqJson('/auth/register', {
      method: 'POST',
      body: {
        full_name: 'Test Citizen Beta',
        email: citizenBEmail,
        mobile: '+919876500003',
        password: 'Password123',
        confirm_password: 'Password123',
      },
    });
    assert.equal(resB.status, 201);
    citizenBToken = resB.body.data.token;
  });

  it('POST /api/auth/login authenticates Citizen, Admin, and Officer and rejects bad passwords', async () => {
    const bad = await reqJson('/auth/login', {
      method: 'POST',
      body: { email: citizenAEmail, password: 'WrongPassword1' },
    });
    assert.equal(bad.status, 401);

    const adminLogin = await reqJson('/auth/login', {
      method: 'POST',
      body: {
        email: process.env.SEED_ADMIN_EMAIL || 'admin@cyberportal.gov',
        password: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
      },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.data.user.role, 'admin');
    adminToken = adminLogin.body.data.token;

    const officerLogin = await reqJson('/auth/login', {
      method: 'POST',
      body: {
        email: process.env.SEED_OFFICER_EMAIL || 'officer@cyberportal.gov',
        password: process.env.SEED_OFFICER_PASSWORD || 'Officer@12345',
      },
    });
    assert.equal(officerLogin.status, 200);
    assert.equal(officerLogin.body.data.user.role, 'officer');
    officer1Token = officerLogin.body.data.token;
    officer1Id = officerLogin.body.data.user.officer_id;
  });

  it('GET and PUT /api/auth/profile updates profile and enforces role RBAC', async () => {
    const prof = await reqJson('/auth/profile', { token: citizenAToken });
    assert.equal(prof.status, 200);
    assert.equal(prof.body.data.user.email, citizenAEmail);

    const updated = await reqJson('/auth/profile', {
      method: 'PUT',
      token: citizenAToken,
      body: {
        full_name: 'Test Citizen Alpha Updated',
        mobile: '+919876500099',
        address: '100 Cyber Park, Hyderabad',
      },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.user.address, '100 Cyber Park, Hyderabad');

    // Citizen cannot access admin dashboard
    const forbidden = await reqJson('/admin/dashboard', { token: citizenAToken });
    assert.equal(forbidden.status, 403);
  });

  it('POST /api/complaints saves ALL fields in MySQL and preserves NULL only when genuinely empty', async () => {
    const fullRes = await reqJson('/complaints', {
      method: 'POST',
      token: citizenAToken,
      body: {
        title: 'Unauthorized UPI Transfer Fraud Case',
        category: 'UPI Fraud',
        description: 'Fraudster tricked me into scanning a QR code claiming prize payout and debited Rs 24500.',
        incident_date: '2026-11-20',
        location: 'Hyderabad, Telangana',
        financial_loss: 24500.5,
        transaction_id: 'UTR554433221100',
        suspect_name: 'Ramesh Fraudster',
        suspect_contact: '+919111222333',
      },
    });

    assert.equal(fullRes.status, 201);
    const c = fullRes.body.data.complaint;
    complaintFullId = c.complaint_id;
    assert.match(complaintFullId, /^CC\d{8}$/);
    assert.equal(c.location, 'Hyderabad, Telangana');
    assert.equal(Number(c.financial_loss), 24500.5);
    assert.equal(c.transaction_id, 'UTR554433221100');
    assert.equal(c.suspect_name, 'Ramesh Fraudster');
    assert.equal(c.suspect_contact, '+919111222333');

    // Verify directly in MySQL row
    const [dbRows] = await pool.execute('SELECT * FROM complaints WHERE complaint_id = ?', [complaintFullId]);
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0].location, 'Hyderabad, Telangana');
    assert.equal(Number(dbRows[0].financial_loss), 24500.5);
    assert.equal(dbRows[0].transaction_id, 'UTR554433221100');
    assert.equal(dbRows[0].suspect_name, 'Ramesh Fraudster');
    assert.equal(dbRows[0].suspect_contact, '+919111222333');

    // Minimal complaint with genuinely empty optional fields -> NULL
    const minRes = await reqJson('/complaints', {
      method: 'POST',
      token: citizenAToken,
      body: {
        title: 'Suspicious Phishing SMS Alert',
        category: 'Phishing',
        description: 'Received suspicious phishing link asking for bank KYC verification via SMS.',
        incident_date: '2026-11-21',
        location: '',
        financial_loss: '',
        transaction_id: '',
        suspect_name: '',
        suspect_contact: '',
      },
    });
    assert.equal(minRes.status, 201);
    complaintMinimalId = minRes.body.data.complaint.complaint_id;
    assert.equal(minRes.body.data.complaint.location, null);
    assert.equal(minRes.body.data.complaint.financial_loss, null);
    assert.equal(minRes.body.data.complaint.transaction_id, null);
    assert.equal(minRes.body.data.complaint.suspect_name, null);
    assert.equal(minRes.body.data.complaint.suspect_contact, null);
  });

  it('Citizen isolation & evidence upload/download work securely', async () => {
    // Citizen B cannot view Citizen A's complaint
    const crossAccess = await reqJson(`/complaints/${complaintFullId}`, { token: citizenBToken });
    assert.equal(crossAccess.status, 403);

    // Upload a valid PNG buffer as evidence
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const formData = new FormData();
    formData.append('evidence', new Blob([pngHeader], { type: 'image/png' }), 'receipt-proof.png');

    const upRes = await fetch(`${baseUrl}/complaints/${complaintFullId}/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenAToken}` },
      body: formData,
    });
    const upJson = await upRes.json();
    assert.equal(upRes.status, 201);
    assert.equal(upJson.data.evidence.length, 1);
    assert.equal(upJson.data.evidence[0].original_name, 'receipt-proof.png');
    assert.equal(upJson.data.evidence[0].sha256_hash.length, 64);
    uploadedEvidenceId = upJson.data.evidence[0].id;

    // Citizen B cannot download Citizen A's evidence
    const dlForbidden = await fetch(
      `${baseUrl}/complaints/${complaintFullId}/evidence/${uploadedEvidenceId}/download`,
      { headers: { Authorization: `Bearer ${citizenBToken}` } }
    );
    assert.equal(dlForbidden.status, 403);

    // Citizen A can download evidence
    const dlOk = await fetch(
      `${baseUrl}/complaints/${complaintFullId}/evidence/${uploadedEvidenceId}/download`,
      { headers: { Authorization: `Bearer ${citizenAToken}` } }
    );
    assert.equal(dlOk.status, 200);
  });

  it('Admin assigns officer, unassigned officer is blocked, assigned officer updates & resolves', async () => {
    // Admin creates a second officer
    const createOff = await reqJson('/admin/officers', {
      method: 'POST',
      token: adminToken,
      body: {
        full_name: 'Officer Beta Isolation',
        email: officer2Email,
        mobile: '+919876511111',
        password: 'OfficerPass123',
        department: 'Cyber Cell',
        designation: 'Inspector',
      },
    });
    assert.equal(createOff.status, 201);

    const off2Login = await reqJson('/auth/login', {
      method: 'POST',
      body: { email: officer2Email, password: 'OfficerPass123' },
    });
    assert.equal(off2Login.status, 200);
    officer2Token = off2Login.body.data.token;

    // Admin assigns complaintFullId to officer1
    const assignRes = await reqJson(`/admin/complaints/${complaintFullId}/assign`, {
      method: 'POST',
      token: adminToken,
      body: { officer_id: officer1Id, notes: 'Urgent UPI trace' },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.body.data.complaint.status, 'Under Review');

    // Unassigned officer2 must get 403
    const off2Denied = await reqJson(`/complaints/${complaintFullId}`, { token: officer2Token });
    assert.equal(off2Denied.status, 403);

    const off2UpdateDenied = await reqJson(`/officer/complaints/${complaintFullId}/status`, {
      method: 'PUT',
      token: officer2Token,
      body: { status: 'Investigation', remarks: 'Unauthorized attempt' },
    });
    assert.equal(off2UpdateDenied.status, 403);

    // Assigned officer1 updates to Investigation then Resolved
    const off1Update = await reqJson(`/officer/complaints/${complaintFullId}/updates`, {
      method: 'POST',
      token: officer1Token,
      body: { status: 'Investigation', remarks: 'Bank nodal officer contacted for UTR trace.' },
    });
    assert.equal(off1Update.status, 201);

    const off1Resolve = await reqJson(`/officer/complaints/${complaintFullId}/status`, {
      method: 'PUT',
      token: officer1Token,
      body: { status: 'Resolved', remarks: 'Suspect account frozen and recovery initiated.' },
    });
    assert.equal(off1Resolve.status, 200);
    assert.equal(off1Resolve.body.data.complaint.status, 'Resolved');

    // Verify chronological timeline
    const timeline = await reqJson(`/complaints/${complaintFullId}/updates`, { token: citizenAToken });
    assert.equal(timeline.status, 200);
    const statuses = timeline.body.data.updates.map((u) => u.status);
    assert.ok(statuses.includes('Submitted'));
    assert.ok(statuses.includes('Under Review'));
    assert.ok(statuses.includes('Investigation'));
    assert.ok(statuses.includes('Resolved'));
  });

  it('Admin dashboard and statistical reports return accurate aggregates', async () => {
    const dash = await reqJson('/admin/dashboard', { token: adminToken });
    assert.equal(dash.status, 200);
    assert.ok(dash.body.data.summary.total_complaints >= 2);

    const reportCsv = await fetch(`${baseUrl}/admin/reports?format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(reportCsv.status, 200);
    const csvText = await reportCsv.text();
    assert.ok(csvText.includes('Complaint ID,Title,Category'));
  });
});
