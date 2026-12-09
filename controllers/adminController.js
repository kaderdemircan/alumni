/**
 * Admin Controller
 * Handles all admin panel routes — requires 'admin' role.
 * Provides CRUD management for Users, Announcements, and Jobs.
 */

const UserModel = require('../models/userModel');
const Announcement = require('../models/announcementModel');
const Job = require('../models/jobPostingModel');
const Application = require('../models/jobApplicationModel');
const escapeHtml = require('../views/escapeHtml');
const adminPreferences = require('../views/adminPreferences');
const { getAnalytics, readAlumniFields } = require('../models/alumniAnalytics');
const { report: loadCareerReport } = require('../models/alumniCareer');
const Event = require('../models/eventModel');
const { notice, adminEvents, eventForm, eventRoster } = require('../views/events');
const readForm = require('../middleware/readForm');
const { careerReport } = require('../views/careerNetwork');
const { renderAnalytics, analyticsLabels } = require('../views/alumniAnalytics');
const { sitePreferences, renderSiteSettings } = require('../views/sitePreferences');
const { mailService, geoWeatherService } = require('../services');

function redirect(res, path, result, action) {
    const query = result.success ? `${action}=true` : 'error=' + encodeURIComponent(result.error || 'The change could not be saved.');
    res.writeHead(303, { Location: path + '?' + query });
    res.end();
}

function errorAlert(req) {
    const error = new URL(req.url, 'http://localhost').searchParams.get('error');
    return error ? `<div class="alert alert-danger" role="alert">${escapeHtml(error)}</div>` : '';
}

function jobFields(body) {
    return {
        title: body.title, company_name: body.company, location: body.location,
        employment_type: body.type, deadline: body.deadline || null, description: body.description
    };
}

function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', c => body += c.toString());
        req.on('end', () => {
            if (!body.trim()) return resolve({});
            const ct = req.headers['content-type'] || '';
            if (ct.includes('application/json')) {
                try { resolve(JSON.parse(body)); } catch { reject(new Error('Invalid JSON')); }
            } else {
                const p = {};
                new URLSearchParams(body).forEach((v, k) => p[k] = v);
                resolve(p);
            }
        });
        req.on('error', reject);
    });
}

// ── Shared nav/style snippet injected into every admin page ──────────────────
const NAV_HTML = (activePage, { t, language }) => `
<style>
  :root{--ink:#111;--cream:#fffefc;--yellow:#fef08a;--slate:#b6ced5;--border:#efeeeb;--red:#e74c3c;--green:#27ae60;}
  *{box-sizing:border-box;margin:0;padding:0;}
  body{font-family:'Inter',system-ui,sans-serif;background:#f4f5f7;color:#222;font-size:14px;}
  .admin-layout{display:flex;min-height:100vh;}
  /* Sidebar */
  .admin-sidebar{width:230px;background:var(--ink);color:#ccc;display:flex;flex-direction:column;flex-shrink:0;position:fixed;top:0;left:0;height:100vh;overflow-y:auto;z-index:200;}
  .sidebar-brand{padding:24px 20px 16px;border-bottom:1px solid #333;}
  .sidebar-brand .dot{width:10px;height:10px;background:var(--yellow);border-radius:50%;display:inline-block;margin-right:8px;}
  .sidebar-brand span{font-size:14px;font-weight:600;color:#fff;letter-spacing:-.2px;}
  .sidebar-brand small{display:block;font-size:11px;color:#888;margin-top:4px;padding-left:18px;}
  .sidebar-nav{flex:1;padding:12px 0;}
  .sidebar-nav a{display:flex;align-items:center;gap:10px;padding:10px 20px;color:#aaa;text-decoration:none;font-size:13px;transition:all .15s;}
  .sidebar-nav a:hover,.sidebar-nav a.active{background:#1a1a1a;color:#fff;}
  .sidebar-nav a.active{border-left:3px solid var(--yellow);color:var(--yellow);}
  .sidebar-nav .nav-icon{font-size:16px;width:20px;text-align:center;}
  .sidebar-section{font-size:10px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#555;padding:16px 20px 6px;}
  .sidebar-footer{padding:16px 20px;border-top:1px solid #222;}
  .sidebar-footer a{color:#888;text-decoration:none;font-size:12px;display:block;margin-bottom:6px;}
  .sidebar-footer a:hover{color:#fff;}
  /* Main area */
  .admin-main{min-width:0;margin-left:230px;flex:1;display:flex;flex-direction:column;}
  .admin-topbar{background:#fff;border-bottom:1px solid var(--border);padding:14px 28px;display:flex;justify-content:space-between;align-items:center;position:sticky;top:0;z-index:100;}
  .admin-topbar h1{font-size:18px;font-weight:600;color:var(--ink);}
  .admin-topbar .topbar-right{display:flex;align-items:center;gap:12px;font-size:13px;color:#666;}
  .admin-content{padding:28px;flex:1;}
  /* Cards */
  .stat-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:28px;}
  .stat-card{background:#fff;border-radius:12px;padding:20px;border:1px solid var(--border);}
  .stat-card .stat-label{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:#888;margin-bottom:8px;}
  .stat-card .stat-value{font-size:36px;font-weight:300;color:var(--ink);line-height:1;}
  .stat-card .stat-sub{font-size:12px;color:#aaa;margin-top:6px;}
  /* Tables */
  .admin-table-wrap{background:#fff;border-radius:12px;border:1px solid var(--border);overflow:auto;}
  .table-header{padding:16px 20px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;}
  .table-header h2{font-size:15px;font-weight:600;color:var(--ink);}
  table{width:100%;border-collapse:collapse;}
  th{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:#888;padding:12px 16px;text-align:left;background:#fafafa;border-bottom:1px solid var(--border);}
  td{padding:12px 16px;border-bottom:1px solid #f0f0f0;font-size:13px;color:#333;vertical-align:middle;}
  tr:last-child td{border-bottom:none;}
  tr:hover td{background:#fafef9;}
  /* Badges */
  .badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;}
  .badge-admin{background:#111;color:#fef08a;}
  .badge-alumni{background:#b6ced5;color:#111;}
  .badge-student{background:#fef9e7;color:#111;border:1px solid #efeeeb;}
  .badge-staff{background:#fef08a;color:#111;}
  .badge-active{background:#d1fae5;color:#065f46;}
  .badge-inactive{background:#fee2e2;color:#991b1b;}
  /* Buttons */
  .btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;text-decoration:none;border:none;transition:all .15s;}
  .btn-primary{background:var(--ink);color:#fff;}
  .btn-primary:hover{background:#333;}
  .btn-danger{background:#fee2e2;color:#991b1b;}
  .btn-danger:hover{background:#fecaca;}
  .btn-warning{background:#fef3c7;color:#92400e;}
  .btn-warning:hover{background:#fde68a;}
  .btn-success{background:#d1fae5;color:#065f46;}
  .btn-sm{padding:4px 10px;font-size:11px;}
  /* Forms */
  .form-card{background:#fff;border-radius:12px;border:1px solid var(--border);padding:24px;margin-bottom:20px;}
  .form-card h2{font-size:16px;font-weight:600;color:var(--ink);margin-bottom:20px;padding-bottom:12px;border-bottom:1px solid var(--border);}
  .form-row{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;}
  .form-group{display:flex;flex-direction:column;gap:6px;}
  .form-group label{font-size:12px;font-weight:600;color:#444;}
  .form-group input,.form-group select,.form-group textarea{padding:9px 12px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:#fafafa;outline:none;transition:border .15s;}
  .form-group input:focus,.form-group select:focus,.form-group textarea:focus{border-color:var(--ink);background:#fff;}
  /* Alert */
  .alert{padding:12px 16px;border-radius:8px;font-size:13px;margin-bottom:20px;}
  .alert-success{background:#d1fae5;color:#065f46;border:1px solid #6ee7b7;}
  .alert-danger{background:#fee2e2;color:#991b1b;border:1px solid #fca5a5;}
  .analytics-total{max-width:650px;margin-bottom:18px;}
  .analytics-note{margin:10px 0;color:inherit;opacity:.78;}
  .analytics-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px;align-items:start;}
  .analytics-card{margin:0;}
  .analytics-bars{list-style:none;display:grid;gap:12px;}
  .analytics-label{display:flex;justify-content:space-between;gap:12px;margin-bottom:4px;overflow-wrap:anywhere;}
  .analytics-label span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums;}
  .analytics-track{height:7px;border-radius:999px;background:#dce5df;overflow:hidden;}
  .analytics-bar{height:100%;background:#54745e;border-radius:inherit;}
  .analytics-bar--missing{background:#74818d;}
  [data-theme="dark"] .analytics-track{background:#39463f;}
  [data-theme="dark"] .analytics-bar{background:#a6c99a;}
  [data-theme="dark"] .analytics-bar--missing{background:#aab8c1;}
  .review-list{display:grid;gap:12px;max-width:850px;margin-top:18px;}
  .review-card{margin:0;overflow-wrap:anywhere;}
  .review-card h2{margin-bottom:12px;}
  .review-card dd{white-space:pre-wrap;}
  .review-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px;}
  .admin-fields{display:grid;gap:8px;}
  .admin-fields dt{font-weight:600;}
  .admin-fields dd{margin-bottom:8px;overflow-wrap:anywhere;}
  html[data-theme="dark"]{color-scheme:dark;--ink:#edf2e9;--cream:#17201c;--border:#39463f;}
  [data-theme="dark"] body{background:#131a17;color:#edf2e9;}
  [data-theme="dark"] .admin-sidebar{background:#101613;}
  [data-theme="dark"] .admin-topbar,[data-theme="dark"] .stat-card,
  [data-theme="dark"] .admin-table-wrap,[data-theme="dark"] .form-card{background:#202a25;}
  [data-theme="dark"] th,[data-theme="dark"] .form-group :is(input,select,textarea){background:#17201c;color:#edf2e9;}
  [data-theme="dark"] :is(td,.form-group label,.stat-label,.stat-sub,.admin-topbar .topbar-right){color:#cbd6ce;border-color:var(--border);}
  [data-theme="dark"] tr:hover td{background:#293730;}
  [data-theme="dark"] .btn-primary{background:#e1ecbe;color:#17201c;}
  @media(max-width:900px){
    .admin-layout{display:block;}
    .admin-sidebar{position:static;width:auto;height:auto;}
    .sidebar-nav{display:flex;flex-wrap:wrap;padding:4px 12px;}
    .sidebar-nav a{padding:8px;}
    .sidebar-section{display:none;}
    .sidebar-footer{display:flex;align-items:center;gap:12px;}
    .admin-main{margin-left:0;}
    .admin-content,.admin-topbar{padding:16px;}
    .stat-grid{grid-template-columns:1fr 1fr;}
  }
  @media(max-width:520px){.form-row{grid-template-columns:1fr;}.topbar-right>span{display:none;}}
</style>
<div class="admin-layout">
  <aside class="admin-sidebar">
    <div class="sidebar-brand">
      <span><span class="dot"></span>${t.panel}</span>
      <small>Alumni Tracking System</small>
    </div>
    <nav class="sidebar-nav">
      <div class="sidebar-section">${t.overview}</div>
      <a href="/admin" class="${activePage==='dashboard'?'active':''}"><span class="nav-icon">📊</span> ${t.dashboard}</a>
      <div class="sidebar-section">${t.manage}</div>
      <a href="/admin/users" class="${activePage==='users'?'active':''}"><span class="nav-icon">👥</span> ${t.users}</a>
      <a href="/admin/announcements" class="${activePage==='announcements'?'active':''}"><span class="nav-icon">📢</span> ${t.announcements}</a>
      <a href="/admin/jobs" class="${activePage==='jobs'?'active':''}"><span class="nav-icon">💼</span> ${t.jobs}</a>
      <a href="/admin/events" class="${activePage === 'events' ? 'active' : ''}">${language === 'tr' ? 'Etkinlikler' : 'Events'}</a>
      <a href="/admin/career" class="${activePage === 'career' ? 'active' : ''}">${language === 'tr' ? 'Kariyer Takibi' : 'Career Tracking'}</a>
      <a href="/admin/analytics" class="${activePage === 'analytics' ? 'active' : ''}">${analyticsLabels[language].analytics}</a>
      <a href="/admin/alumni-review" class="${activePage === 'review' ? 'active' : ''}">${t.review}</a>
      <a href="/admin/profile" class="${activePage === 'profile' ? 'active' : ''}">${t.profile}</a>
      <a href="/admin/settings" class="${activePage === 'settings' ? 'active' : ''}">${t.settings}</a>
      <div class="sidebar-section">Outbound Services</div>
      <a href="/admin/mail-test" class="${activePage === 'mail-test' ? 'active' : ''}"><span class="nav-icon">📧</span> ${t.mailTest}</a>
      <a href="/admin/services" class="${activePage === 'services' ? 'active' : ''}"><span class="nav-icon">🌐</span> ${t.services}</a>
    </nav>
    <div class="sidebar-footer">
      <a href="/">← ${t.back}</a>
      <form method="post" action="/logout"><button type="submit" class="btn btn-sm">${t.logout}</button></form>
    </div>
  </aside>
  <div class="admin-main">
`;

const NAV_CLOSE = `</div></div>`;

// ── Topbar helper ─────────────────────────────────────────────────────────────
function topbar(title, session, extraHtml = '') {
    const role = session && session.role ? session.role : 'admin';
    const name = session && session.name ? session.name : 'Admin';
    return `
    <div class="admin-topbar">
      <h1>${title}</h1>
      <div class="topbar-right">
        ${extraHtml}
        <span>👤 ${escapeHtml(name)}</span>
        <span class="badge badge-admin">${role.toUpperCase()}</span>
      </div>
    </div>
    <div class="admin-content">`;
}

function sendPage(req, res, html) {
    const preferences = sitePreferences(req);
    const { language, theme, t } = adminPreferences(preferences);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!DOCTYPE html><html lang="${language}" data-theme="${theme}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.panel} — Alumni</title><link rel="stylesheet" href="/nav.css"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&display=swap" rel="stylesheet"></head><body>${html}${renderSiteSettings(preferences)}</body></html>`);
}

// ═════════════════════════════════════════════════════════════════════════════
class AdminController {

    async events(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const result = new URL(req.url, 'http://localhost').searchParams.get('result');
        const html = NAV_HTML('events', preferences) +
            topbar('Events', req.session, '<a href="/admin/events/new" class="btn btn-primary">Create Event</a>') +
            adminEvents(await Event.list(), result) + '</div>' + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async eventManage(req, res, id, invalid = '') {
        const preferences = adminPreferences(sitePreferences(req));
        const event = id ? (await Event.list()).find(item => Number(item.id) === id) : null;
        if (id && !event) {
            res.writeHead(303, { Location: '/admin/events?result=missing' });
            return res.end();
        }
        const result = new URL(req.url, 'http://localhost').searchParams.get('result');
        const html = NAV_HTML('events', preferences) +
            topbar(event ? 'Manage Event' : 'Create Event', req.session) + notice(result, invalid) +
            eventForm(event || {}) + (event ? eventRoster(event, await Event.roster(id)) : '') + '</div>' + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async eventSave(req, res, id) {
        const body = await readForm(req);
        let details;
        try { details = Event.parseEvent(body); }
        catch (error) { return this.eventManage(req, res, id, error.message); }
        const result = await Event.save(id, req.session.userId, details);
        const location = id && result !== 'missing' ? '/admin/events/' + id : '/admin/events';
        res.writeHead(303, { Location: location + '?result=' + result });
        res.end();
    }

    async eventAttendance(req, res, id, member) {
        const { action } = await readForm(req);
        const result = await Event.markAttendance(id, member, action);
        res.writeHead(303, { Location: '/admin/events/' + id + '?result=' + result });
        res.end();
    }

    async career(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const html = NAV_HTML('career', preferences) +
            topbar(preferences.language === 'tr' ? 'Kariyer Takibi' : 'Career Tracking', req.session) +
            careerReport(await loadCareerReport()) + '</div>' + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async analytics(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const data = await getAnalytics();
        const html = NAV_HTML('analytics', preferences) +
            topbar(analyticsLabels[preferences.language].analytics, req.session) +
            renderAnalytics(data, preferences.language) + '</div>' + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async alumniReview(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const { t } = preferences;
        const pending = await UserModel.pendingApplications();
        const result = new URL(req.url, 'http://localhost').searchParams.get('result');
        const message = result === 'approved' ? t.approved : result === 'rejected' ? t.rejected :
            result === 'changed' ? t.changed : '';
        const cards = pending.map(account => `
            <article class="form-card review-card">
                <h2>${escapeHtml(account.name)} ${escapeHtml(account.surname)}</h2>
                <dl class="admin-fields">
                    <dt>${t.email}</dt><dd>${escapeHtml(account.email)}</dd>
                    <dt>${t.role}</dt><dd>${account.requested_role === 'student' ? t.student : t.alumni}</dd>
                    <dt>${t.studentNumber}</dt><dd>${escapeHtml(account.application_student_number || '—')}</dd>
                    ${account.requested_role === 'alumni' ? `<dt>${t.graduationYear}</dt><dd>${escapeHtml(account.graduation_year || '—')}</dd>` : ''}
                    <dt>${t.details}</dt><dd>${escapeHtml(account.graduation_details || '—')}</dd>
                    <dt>${t.academicMatch}</dt><dd>${account.matches?.length
                        ? `<ul>${account.matches.map(record => `<li>${escapeHtml([record.name + ' ' + record.surname, record.faculty,
                            record.department, record.graduation_year].filter(Boolean).join(' · '))}</li>`).join('')}</ul>`
                        : t.noAcademicMatch}</dd>
                </dl>
                <div class="review-actions">
                    <form method="post" action="/admin/alumni-review/${Number(account.id)}/approve">
                        <button class="btn btn-success" type="submit">${t.approve}</button>
                    </form>
                    <form method="post" action="/admin/alumni-review/${Number(account.id)}/reject">
                        <button class="btn btn-danger" type="submit">${t.reject}</button>
                    </form>
                </div>
            </article>`).join('');
        const html = NAV_HTML('review', preferences) + topbar(t.review, req.session) +
            `${message ? `<p class="alert alert-success" role="status">${message}</p>` : ''}
             <p>${t.reviewHelp}</p>
             <div class="review-list">${cards || `<p>${t.none}</p>`}</div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async reviewApplication(req, res, id, action) {
        const changed = await UserModel.reviewApplication(id, action);
        const result = changed ? (action === 'approve' ? 'approved' : 'rejected') : 'changed';
        res.writeHead(303, { Location: '/admin/alumni-review?result=' + result });
        res.end();
    }

    async profile(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const { t } = preferences;
        const user = await UserModel.getById(req.session.userId);
        if (!user) {
            res.writeHead(303, { Location: '/login' });
            return res.end();
        }
        const fields = [[t.name, user.name + ' ' + user.surname], [t.email, user.email],
            [t.role, t.administrator], [t.city, user.city], [t.birthday, user.birthday]];
        const html = NAV_HTML('profile', preferences) + topbar(t.profile, req.session) +
            `<div class="form-card"><dl class="admin-fields">${fields.map(([label, value]) =>
                `<dt>${label}</dt><dd>${escapeHtml(value || '—')}</dd>`).join('')}</dl></div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    settings(req, res, invalid = false) {
        const preferences = adminPreferences(sitePreferences(req));
        const { language, theme, t } = preferences;
        const saved = new URL(req.url, 'http://localhost').searchParams.get('saved') === 'true';
        const html = NAV_HTML('settings', preferences) + topbar(t.settings, req.session) +
            `${invalid ? `<p class="alert alert-danger" role="alert">${t.invalid}</p>` : ''}
            ${saved && !invalid ? `<p class="alert alert-success" role="status">${t.saved}</p>` : ''}
            <form class="form-card" method="post" action="/admin/settings">
                <div class="form-row">
                    <div class="form-group"><label for="admin-language">${t.language}</label>
                        <select id="admin-language" name="language">
                            <option value="en" ${language === 'en' ? 'selected' : ''}>English</option>
                            <option value="tr" ${language === 'tr' ? 'selected' : ''}>Türkçe</option>
                        </select>
                    </div>
                    <div class="form-group"><label for="admin-theme">${t.theme}</label>
                        <select id="admin-theme" name="theme">
                            <option value="light" ${theme === 'light' ? 'selected' : ''}>${t.light}</option>
                            <option value="dark" ${theme === 'dark' ? 'selected' : ''}>${t.dark}</option>
                        </select>
                    </div>
                </div>
                <button class="btn btn-primary" type="submit">${t.save}</button>
            </form></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async saveSettings(req, res) {
        const body = await parseBody(req);
        if (!body || !['en', 'tr'].includes(body.language) || !['light', 'dark'].includes(body.theme)) {
            return this.settings(req, res, true);
        }
        const saved = await UserModel.updateAccount(req.session.userId, {
            admin_language: body.language, admin_theme: body.theme
        });
        if (!saved) throw new Error('Could not save administrator settings.');
        const secure = req.socket.encrypted || process.env.SESSION_COOKIE_SECURE === 'true' ? '; Secure' : '';
        const options = 'Path=/; SameSite=Lax; Max-Age=31536000' + secure;
        res.setHeader('Set-Cookie', [
            `alumni_language=${body.language}; ${options}`,
            `alumni_theme=${body.theme}; ${options}`
        ]);
        res.writeHead(303, { Location: '/admin/settings?saved=true' });
        res.end();
    }

    // ── Outbound Service 1: Mailtrap Mail Test & Configuration ──────────────
    mailTest(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const { t } = preferences;
        const status = mailService.getConfigStatus();
        const logs = mailService.getRecentLogs(15);
        const params = new URL(req.url, 'http://localhost').searchParams;
        const sent = params.get('sent');
        const configSaved = params.get('config') === 'saved';
        const info = params.get('info');
        const err = params.get('error');

        let alert = '';
        if (err) {
            alert = `<div class="alert alert-danger" role="alert">⚠️ ${escapeHtml(err)}</div>`;
        } else if (sent === 'true') {
            alert = `<div class="alert alert-success" role="status">✅ Mailtrap accepted the test email${info ? ` (${escapeHtml(info)})` : ''}.</div>`;
        } else if (sent === 'simulated') {
            alert = `<div class="alert alert-warning" style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;" role="status">ℹ️ Mailtrap credentials are not configured yet — simulated delivery logged. ${info ? escapeHtml(info) : ''}</div>`;
        } else if (configSaved) {
            alert = `<div class="alert alert-success" role="status">✅ Mailtrap configuration saved to local runtime config.</div>`;
        }

        const logRows = logs.map(entry => {
            const badgeClass = entry.status === 'sent' ? 'badge-active' : entry.status === 'failed' ? 'badge-inactive' : 'badge-student';
            return `<tr>
                <td>${escapeHtml(entry.timestamp)}</td>
                <td><span class="badge badge-alumni">${escapeHtml(entry.category)}</span></td>
                <td>${escapeHtml(entry.to)}</td>
                <td>${escapeHtml(entry.subject)}</td>
                <td>${escapeHtml(entry.transport)}</td>
                <td><span class="badge ${badgeClass}">${escapeHtml(entry.status)}</span></td>
                <td>${escapeHtml(entry.detail || '—')}</td>
            </tr>`;
        }).join('') || '<tr><td colspan="7" style="text-align:center;color:#888;">No emails recorded yet.</td></tr>';

        const html = NAV_HTML('mail-test', preferences) +
            topbar(t.mailTest, req.session, `<span class="badge ${status.configured ? 'badge-active' : 'badge-inactive'}">${status.configured ? 'Mailtrap Configured (' + escapeHtml(status.mode) + ')' : 'Mailtrap Not Configured'}</span>`) + `
            ${alert}
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px;">
                <form class="form-card" method="POST" action="/admin/mail-test" style="margin-bottom:0;">
                    <h2>📧 Send Test Email</h2>
                    <div class="form-group" style="margin-bottom:14px;">
                        <label for="test-to">Recipient Email *</label>
                        <input id="test-to" type="email" name="to" required placeholder="recipient@example.com">
                    </div>
                    <div class="form-group" style="margin-bottom:14px;">
                        <label for="test-template">Email Template</label>
                        <select id="test-template" name="template">
                            <option value="custom">Custom Test Message</option>
                            <option value="registration">Registration Welcome Preview</option>
                            <option value="reset_password">Password Reset Link Preview</option>
                        </select>
                    </div>
                    <div class="form-group" style="margin-bottom:14px;">
                        <label for="test-subject">Subject</label>
                        <input id="test-subject" name="subject" value="Mailtrap Test Email — Alumni Tracking System">
                    </div>
                    <div class="form-group" style="margin-bottom:18px;">
                        <label for="test-message">Message Body (for Custom template)</label>
                        <textarea id="test-message" name="message" rows="4" placeholder="Hello from Alumni Tracking System Admin Panel!">Hello! This is a test email from the Alumni Tracking System Mailtrap integration.</textarea>
                    </div>
                    <button class="btn btn-primary" type="submit">Send Test Email →</button>
                </form>

                <form class="form-card" method="POST" action="/admin/mail-test/config" style="margin-bottom:0;">
                    <h2>⚙️ Mailtrap.io Configuration</h2>
                    <p style="font-size:12px;color:#666;margin-bottom:14px;">
                        1. Register at <a href="https://mailtrap.io" target="_blank" rel="noopener">mailtrap.io</a> and open <strong>Email Testing → Sandboxes → My Sandbox → Integration</strong>.<br>
                        2. Set <code>MAILTRAP_API_TOKEN</code> in <code>.env</code> for HTTP API modes. Restart the app after changing <code>.env</code>. <code>MAILTRAP_MODE</code> and <code>MAIL_FROM_EMAIL</code> in <code>.env</code> take precedence over the saved form values.
                    </p>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="mt-mode">Transport Mode</label>
                            <select id="mt-mode" name="mode">
                                <option value="sandbox_smtp" ${status.mode === 'sandbox_smtp' ? 'selected' : ''}>Sandbox SMTP (sandbox.smtp.mailtrap.io)</option>
                                <option value="sandbox_api" ${status.mode === 'sandbox_api' ? 'selected' : ''}>Sandbox HTTP API</option>
                                <option value="live_api" ${status.mode === 'live_api' ? 'selected' : ''}>Live Sending HTTP API</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="mt-base-url">App Base URL</label>
                            <input id="mt-base-url" name="baseUrl" value="${escapeHtml(status.baseUrl)}" placeholder="http://localhost:8080">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="mt-from-name">From Name</label>
                            <input id="mt-from-name" name="fromName" value="${escapeHtml(status.fromName)}">
                        </div>
                        <div class="form-group">
                            <label for="mt-from-email">From Email</label>
                            <input id="mt-from-email" type="email" name="fromEmail" value="${escapeHtml(status.fromEmail)}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="mt-host">SMTP Host</label>
                            <input id="mt-host" name="host" value="${escapeHtml(status.host)}">
                        </div>
                        <div class="form-group">
                            <label for="mt-port">SMTP Port</label>
                            <input id="mt-port" type="number" name="port" value="${escapeHtml(status.port)}">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="mt-user">SMTP Username ${status.userMasked ? `<small style="color:#888;">(${escapeHtml(status.userMasked)})</small>` : ''}</label>
                            <input id="mt-user" name="user" placeholder="Leave blank to keep current">
                        </div>
                        <div class="form-group">
                            <label for="mt-pass">SMTP Password ${status.hasPass ? '<small style="color:#888;">(configured)</small>' : ''}</label>
                            <input id="mt-pass" type="password" name="pass" placeholder="Leave blank to keep current">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <span>API token ${status.hasApiToken ? 'configured' : 'required for HTTP API modes'}</span>
                            <a href="https://mailtrap.io/sending/email_logs" target="_blank" rel="noopener noreferrer">View Mailtrap Email Logs</a>
                        </div>
                        <div class="form-group">
                            <label for="mt-inbox">Sandbox Inbox ID</label>
                            <input id="mt-inbox" name="inboxId" value="${escapeHtml(status.inboxId)}" placeholder="Required for Sandbox API">
                        </div>
                    </div>
                    <button class="btn btn-primary" type="submit">Save Mailtrap Config</button>
                </form>
            </div>

            <div class="admin-table-wrap">
                <div class="table-header"><h2>Recent Outbound Mail Activity (${logs.length})</h2></div>
                <table>
                    <thead><tr><th>Time</th><th>Category</th><th>To</th><th>Subject</th><th>Transport</th><th>Status</th><th>Details</th></tr></thead>
                    <tbody>${logRows}</tbody>
                </table>
            </div>
            </div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async sendMailTest(req, res) {
        const body = await parseBody(req);
        const result = await mailService.sendTestEmail({
            to: body.to,
            subject: body.subject,
            message: body.message,
            template: body.template
        });
        if (!result.success) {
            return redirect(res, '/admin/mail-test', { error: result.error || 'Could not send test email.' });
        }
        const statusFlag = result.simulated ? 'simulated' : 'true';
        const info = result.messageId || result.message || '';
        res.writeHead(303, { Location: `/admin/mail-test?sent=${statusFlag}&info=${encodeURIComponent(info)}` });
        res.end();
    }

    async saveMailConfig(req, res) {
        const body = await parseBody(req);
        const result = mailService.saveConfig(body);
        if (!result.success) {
            return redirect(res, '/admin/mail-test', { error: result.error });
        }
        res.writeHead(303, { Location: '/admin/mail-test?config=saved' });
        res.end();
    }

    // ── Outbound Service 2: OpenStreetMap Nominatim + Open-Meteo ──────────────
    async servicesPage(req, res) {
        const preferences = adminPreferences(sitePreferences(req));
        const { t } = preferences;
        const mailStatus = mailService.getConfigStatus();
        const geoStatus = geoWeatherService.getStatus();
        const city = (new URL(req.url, 'http://localhost').searchParams.get('city') || '').trim();
        const lookup = city ? await geoWeatherService.lookupCityWeather(city) : null;

        let lookupHtml = '';
        if (lookup && lookup.ok) {
            lookupHtml = `
            <div class="alert alert-success" role="status">
                <strong>${escapeHtml(lookup.weather.icon)} ${escapeHtml(lookup.location.name)}</strong><br>
                Coordinates: <code>${lookup.location.lat}, ${lookup.location.lon}</code> ·
                Temperature: <strong>${lookup.weather.temperatureC}°C</strong> ·
                Conditions: <strong>${escapeHtml(lookup.weather.description)}</strong> ·
                Wind: ${lookup.weather.windspeedKmh} km/h
                ${lookup.cached ? ' · <em>(cached)</em>' : ''}
            </div>`;
        } else if (lookup && !lookup.ok) {
            lookupHtml = `<div class="alert alert-danger" role="alert">⚠️ ${escapeHtml(lookup.error)}</div>`;
        }

        const html = NAV_HTML('services', preferences) +
            topbar(t.services, req.session) + `
            <div class="stat-grid" style="grid-template-columns:1fr 1fr;">
                <div class="stat-card">
                    <div class="stat-label">Outbound Service 1 — Mailing</div>
                    <div class="stat-value" style="font-size:24px;">Mailtrap.io</div>
                    <div class="stat-sub">Mode: ${escapeHtml(mailStatus.mode)} · ${mailStatus.configured ? 'Configured' : 'Awaiting credentials'} · <a href="/admin/mail-test">Open Mail Test →</a></div>
                </div>
                <div class="stat-card">
                    <div class="stat-label">Outbound Service 2 — Geocoding &amp; Weather</div>
                    <div class="stat-value" style="font-size:24px;">OpenStreetMap + Open-Meteo</div>
                    <div class="stat-sub">Zero-key REST APIs · Geo cache: ${geoStatus.geoCacheEntries} · Weather cache: ${geoStatus.weatherCacheEntries}</div>
                </div>
            </div>

            <form class="form-card" method="GET" action="/admin/services">
                <h2>🌍 Test City Geocoding &amp; Live Weather Lookup</h2>
                <p style="font-size:13px;color:#666;margin-bottom:16px;">Resolves any alumni city or event venue via OpenStreetMap Nominatim and fetches current weather via Open-Meteo.</p>
                <div class="form-row">
                    <div class="form-group">
                        <label for="service-city">City / Event Location</label>
                        <input id="service-city" name="city" value="${escapeHtml(city)}" placeholder="e.g. Istanbul, Ankara, London" required>
                    </div>
                    <div class="form-group" style="justify-content:flex-end;">
                        <button class="btn btn-primary" type="submit" style="align-self:flex-start;">Lookup Location &amp; Weather →</button>
                    </div>
                </div>
                ${lookupHtml}
            </form>
            </div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    // ── Dashboard ─────────────────────────────────────────────────────────────
    async dashboard(req, res) {
        const { t } = adminPreferences(sitePreferences(req));
        const [users, announcements, jobs, apps] = await Promise.all([
            UserModel.getAll(), Announcement.getAll(), Job.getAll(), Application.getAll()
        ]);

        const roleCounts = Object.create(null);
        users.forEach(u => { roleCounts[u.role||'unknown'] = (roleCounts[u.role||'unknown']||0)+1; });

        const roleBreakdown = Object.entries(roleCounts)
            .map(([r,c]) => `<tr><td>${escapeHtml(r)}</td><td><strong>${c}</strong></td><td><div style="background:#fef08a;height:8px;border-radius:4px;width:${Math.round(c/users.length*100)}%"></div></td></tr>`)
            .join('');

        const recentUsers = users.slice(-5).reverse().map(u => `
            <tr>
                <td><strong>#${escapeHtml(u.id)}</strong></td>
                <td>${escapeHtml(u.name)} ${escapeHtml(u.surname)}</td>
                <td>${escapeHtml(u.email||'—')}</td>
                <td><span class="badge badge-${escapeHtml(u.role || 'alumni')}">${escapeHtml(u.role || 'alumni')}</span></td>
            </tr>`).join('');

        const html = NAV_HTML('dashboard', adminPreferences(sitePreferences(req))) +
            topbar(t.dashboard, req.session, `<a class="btn btn-primary" href="/admin/alumni-review">${t.queue}</a>`) + `
            <div class="stat-grid">
                <div class="stat-card"><div class="stat-label">${t.totalUsers}</div><div class="stat-value">${users.length}</div><div class="stat-sub">${t.allRoles}</div></div>
                <div class="stat-card"><div class="stat-label">${t.announcements}</div><div class="stat-value">${announcements.length}</div><div class="stat-sub">${t.posted}</div></div>
                <div class="stat-card"><div class="stat-label">${t.jobs}</div><div class="stat-value">${jobs.length}</div><div class="stat-sub">${t.activeOpen}</div></div>
                <div class="stat-card"><div class="stat-label">${t.applications}</div><div class="stat-value">${apps.length}</div><div class="stat-sub">${t.submitted}</div></div>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">
              <div class="admin-table-wrap">
                <div class="table-header"><h2>${t.roleBreakdown}</h2></div>
                <table><thead><tr><th>Role</th><th>Count</th><th>Share</th></tr></thead>
                <tbody>${roleBreakdown}</tbody></table>
              </div>
              <div class="admin-table-wrap">
                <div class="table-header"><h2>Recent Registrations</h2></div>
                <table><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th></tr></thead>
                <tbody>${recentUsers}</tbody></table>
              </div>
            </div>
            </div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    // ── Users List ────────────────────────────────────────────────────────────
    async usersList(req, res) {
        const users = await UserModel.getAll();
        const url = req.url;
        let alert = '';
        if (url.includes('deleted=true')) alert = '<div class="alert alert-success">✅ User deleted successfully.</div>';
        if (url.includes('updated=true')) alert = '<div class="alert alert-success">✅ User updated successfully.</div>';
        if (url.includes('created=true')) alert = '<div class="alert alert-success">✅ User created successfully.</div>';

        const rows = users.map(u => `
            <tr>
                <td><strong>#${escapeHtml(u.id)}</strong></td>
                <td>${escapeHtml(u.name)} ${escapeHtml(u.surname)}</td>
                <td>${escapeHtml(u.email||'—')}</td>
                <td><span class="badge badge-${escapeHtml(u.role || 'alumni')}">${escapeHtml(u.role || 'alumni')}</span></td>
                <td>${escapeHtml(u.city||'—')}</td>
                <td><span class="badge badge-${escapeHtml(u.status||'active')}">${escapeHtml(u.status||'active')}</span></td>
                <td style="display:flex;gap:6px;align-items:center;">
                    <a href="/admin/users/${escapeHtml(u.id)}/edit" class="btn btn-warning btn-sm">✏️ Edit</a>
                    <form action="/admin/users/${escapeHtml(u.id)}/delete" method="POST" style="display:inline;" onsubmit="return confirm('Delete #${escapeHtml(u.id)} ${escapeHtml(u.name)} ${escapeHtml(u.surname)}?')">
                        <button type="submit" class="btn btn-danger btn-sm">🗑️ Del</button>
                    </form>
                </td>
            </tr>`).join('');

        const html = NAV_HTML('users', adminPreferences(sitePreferences(req))) +
            topbar('User Management', req.session, `<a href="/admin/users/new" class="btn btn-primary">+ New User</a>`) + `
            ${errorAlert(req) || alert}
            <div class="admin-table-wrap">
                <div class="table-header"><h2>All Users (${users.length})</h2>
                    <input oninput="filterTable(this,'usersTable')" placeholder="🔍 Search..." style="padding:7px 12px;border:1px solid #efeeeb;border-radius:8px;font-size:13px;width:220px;">
                </div>
                <table id="usersTable"><thead><tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>City</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>${rows}</tbody></table>
            </div>
            </div>
            <script>function filterTable(inp,id){const q=inp.value.toLowerCase();document.querySelectorAll('#'+id+' tbody tr').forEach(r=>{r.style.display=r.textContent.toLowerCase().includes(q)?'':'none';});}</script>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    // ── New User Form ─────────────────────────────────────────────────────────
    async usersNew(req, res) {
        const html = NAV_HTML('users', adminPreferences(sitePreferences(req))) +
            topbar('Create User', req.session) + `
            <div class="form-card">
                <h2>➕ New User</h2>
                <form method="POST" action="/admin/users/new">
                    <div class="form-row">
                        <div class="form-group"><label>First Name *</label><input name="name" required placeholder="Kader"></div>
                        <div class="form-group"><label>Surname *</label><input name="surname" required placeholder="Demircan"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Email *</label><input type="email" name="email" required placeholder="user@email.com"></div>
                        <div class="form-group"><label>Password *</label><input type="password" name="password" required placeholder="min 6 chars" minlength="6"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Role</label>
                            <select name="role">
                                <option value="alumni">Alumni</option>
                                <option value="student">Student</option>
                                <option value="staff">University Staff</option>
                                <option value="admin">Admin</option>
                            </select>
                        </div>
                        <div class="form-group"><label>Status</label>
                            <select name="status"><option value="active">Active</option><option value="inactive">Inactive</option></select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Student number (student or alumni)</label><input name="student_number" maxlength="50"></div>
                        <div class="form-group"><label>Graduation year (alumni)</label><input name="graduation_year" type="number" min="1900" max="${new Date().getUTCFullYear()}"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>City</label><input name="city" placeholder="İstanbul"></div>
                        <div class="form-group"><label>Birthday</label><input type="date" name="birthday"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Bio</label><textarea name="bio" rows="3" placeholder="Short bio..."></textarea></div>
                    <button type="submit" class="btn btn-primary">Create User →</button>
                    <a href="/admin/users" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div>
            </div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async usersCreate(req, res) {
        const result = await UserModel.register(await parseBody(req), { admin: true });
        redirect(res, result.success ? '/admin/users' : '/admin/users/new', result, 'created');
    }

    // ── Edit User ─────────────────────────────────────────────────────────────
    async usersEdit(req, res, id) {
        const user = await UserModel.getById(id);
        if (!user) { res.writeHead(302,{Location:'/admin/users'}); return res.end(); }

        const alert = errorAlert(req);

        const roleOpts = [...new Set(['student', 'alumni', 'staff', 'admin', user.role].filter(Boolean))]
            .map(r => `<option value="${escapeHtml(r)}" ${user.role===r?'selected':''}>${r === 'staff' ? 'University Staff' : escapeHtml(r.charAt(0).toUpperCase() + r.slice(1))}</option>`).join('');

        const html = NAV_HTML('users', adminPreferences(sitePreferences(req))) +
            topbar(`Edit User #${escapeHtml(user.id)}`, req.session) + `
            ${alert}
            <div class="form-card">
                <h2>✏️ Edit — ${escapeHtml(user.name)} ${escapeHtml(user.surname)}</h2>
                <form method="POST" action="/admin/users/${escapeHtml(user.id)}/edit">
                    <div class="form-row">
                        <div class="form-group"><label>First Name</label><input name="name" value="${escapeHtml(user.name||'')}" required></div>
                        <div class="form-group"><label>Surname</label><input name="surname" value="${escapeHtml(user.surname||'')}" required></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Email</label><input type="email" name="email" value="${escapeHtml(user.email||'')}"></div>
                        <div class="form-group"><label>New Password <small style="color:#aaa">(leave blank to keep)</small></label><input type="password" name="password" placeholder="••••••••"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Role</label><select name="role">${roleOpts}</select></div>
                        <div class="form-group"><label>Status</label>
                            <select name="status">
                                <option value="active" ${user.status==='active'?'selected':''}>Active</option>
                                <option value="inactive" ${user.status==='inactive'?'selected':''}>Inactive</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>City</label><input name="city" value="${escapeHtml(user.city||'')}"></div>
                        <div class="form-group"><label>Birthday</label><input type="date" name="birthday" value="${escapeHtml(user.birthday||'')}"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Age</label><input type="number" name="age" value="${escapeHtml(user.age ?? '')}"></div>
                        <div class="form-group"><label>Phone</label><input name="phone" value="${escapeHtml(user.phone||'')}"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Bio</label><textarea name="bio" rows="3">${escapeHtml(user.bio||'')}</textarea></div>
                    <fieldset class="form-card">
                        <legend>Alumni Analytics</legend>
                        <div class="form-row">
                            <div class="form-group"><label for="edit-grad-year">Graduation Year</label><input id="edit-grad-year" type="number" min="1900" name="graduation_year" value="${escapeHtml(user.graduation_year)}"></div>
                            <div class="form-group"><label for="edit-faculty">Faculty</label><input id="edit-faculty" name="faculty" maxlength="150" value="${escapeHtml(user.faculty)}"></div>
                            <div class="form-group"><label for="edit-department">Department</label><input id="edit-department" name="department" maxlength="150" value="${escapeHtml(user.department)}"></div>
                            <div class="form-group"><label for="edit-country">Country of Residence</label><input id="edit-country" name="country" maxlength="100" value="${escapeHtml(user.country)}"></div>
                            <div class="form-group"><label for="edit-employment">Employment Status</label>
                                <select id="edit-employment" name="employment_status">
                                    <option value="">Not Reported</option>
                                    ${Object.entries({ employed: 'Employed', seeking: 'Looking for Work', unemployed: 'Unemployed and Not Looking' }).map(([value, label]) =>
                                        `<option value="${value}"${user.employment_status === value ? ' selected' : ''}>${label}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                    </fieldset>
                    <button type="submit" class="btn btn-primary">Save Changes →</button>
                    <a href="/admin/users" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div>
            </div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async usersUpdate(req, res, id) {
        const body = await parseBody(req);
        const user = await UserModel.getById(id);
        const editPage = `/admin/users/${id}/edit`;
        if (!user) return redirect(res, '/admin/users', { error: 'Account not found.' });
        if (body.role !== user.role && (user.role === 'applicant' || ['student', 'alumni'].includes(body.role))) {
            return redirect(res, editPage, { error: 'Use application review to grant a student or alumni role.' });
        }
        if (!['student', 'alumni', 'staff', 'admin', user.role].includes(body.role) ||
            !['active', 'inactive'].includes(body.status) || !body.name?.trim() || !body.surname?.trim() ||
            (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) ||
            (body.age && (!Number.isInteger(Number(body.age)) || Number(body.age) < 0 || Number(body.age) > 120)) ||
            (body.password && (body.password.length < 6 || body.password.length > 256))) {
            return redirect(res, editPage, { error: 'Check the account details and try again.' });
        }
        if (Number(id) === req.session.userId && (body.role !== 'admin' || body.status !== 'active')) {
            return redirect(res, editPage, { error: 'Your own account must remain an active administrator.' });
        }
        const email = body.email?.trim().toLowerCase() || user.email;
        const existing = await UserModel.findByEmail(email);
        if (existing && existing.id !== user.id) {
            return redirect(res, editPage, { error: 'An account with this email address already exists.' });
        }
        const changes = {
            name: body.name.trim(), surname: body.surname.trim(), email,
            city: body.city, phone: body.phone, bio: body.bio, birthday: body.birthday || null,
            age: body.age ? Number(body.age) : null, role: body.role, status: body.status
        };
        if (body.role === 'alumni') {
            try {
                Object.assign(changes, readAlumniFields(body));
            } catch (error) {
                return redirect(res, editPage, { error: error.message });
            }
        }
        if (body.password) changes.password_hash = UserModel.hashPassword(body.password);
        const success = await UserModel.updateAccount(id, changes);
        redirect(res, '/admin/users', { success }, 'updated');
    }

    async usersDelete(req, res, id) {
        const result = Number(id) === req.session.userId
            ? { error: 'You cannot delete your own administrator account.' }
            : await UserModel.delete(id);
        redirect(res, '/admin/users', result, 'deleted');
    }

    // ── Announcements ─────────────────────────────────────────────────────────
    async announcementsList(req, res) {
        const items = await Announcement.getAll();
        const url = req.url;
        let alert = '';
        if (url.includes('deleted=true')) alert = '<div class="alert alert-success">✅ Announcement deleted.</div>';
        if (url.includes('created=true')) alert = '<div class="alert alert-success">✅ Announcement created.</div>';
        if (url.includes('updated=true')) alert = '<div class="alert alert-success">✅ Announcement updated.</div>';

        const rows = items.map(a => `
            <tr>
                <td><strong>#${escapeHtml(a.id)}</strong></td>
                <td>${escapeHtml(a.title)}</td>
                <td>${escapeHtml(a.author||'—')}</td>
                <td>${escapeHtml(a.category||'—')}</td>
                <td><span class="badge" style="background:#fef9e7;color:#111;border:1px solid #efeeeb;">${escapeHtml(a.priority||'Normal')}</span></td>
                <td>${escapeHtml(a.date||'—')}</td>
                <td style="display:flex;gap:6px;">
                    <a href="/admin/announcements/${escapeHtml(a.id)}/edit" class="btn btn-warning btn-sm">✏️</a>
                    <form action="/admin/announcements/${escapeHtml(a.id)}/delete" method="POST" style="display:inline;" onsubmit="return confirm('Delete this announcement?')">
                        <button class="btn btn-danger btn-sm">🗑️</button>
                    </form>
                </td>
            </tr>`).join('');

        const html = NAV_HTML('announcements', adminPreferences(sitePreferences(req))) +
            topbar('Announcements', req.session, `<a href="/admin/announcements/new" class="btn btn-primary">+ New</a>`) + `
            ${errorAlert(req) || alert}
            <div class="admin-table-wrap">
                <div class="table-header"><h2>All Announcements (${items.length})</h2></div>
                <table><thead><tr><th>ID</th><th>Title</th><th>Author</th><th>Category</th><th>Priority</th><th>Date</th><th>Actions</th></tr></thead>
                <tbody>${rows}</tbody></table>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    announcementsNew(req, res) {
        const html = NAV_HTML('announcements', adminPreferences(sitePreferences(req))) +
            topbar('New Announcement', req.session) + `
            <div class="form-card">
                <h2>➕ New Announcement</h2>
                <form method="POST" action="/admin/announcements/new">
                    <div class="form-group" style="margin-bottom:16px;"><label>Title *</label><input name="title" required placeholder="Announcement title"></div>
                    <div class="form-row">
                        <div class="form-group"><label>Author</label><input name="author" placeholder="Rektörlük Ofisi"></div>
                        <div class="form-group"><label>Category</label>
                            <select name="category"><option>Events</option><option>Careers</option><option>Academic</option><option>General</option><option>Other</option></select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Priority</label>
                            <select name="priority"><option>Normal</option><option>Önemli</option><option>Acil</option></select>
                        </div>
                        <div class="form-group"><label>Date</label><input type="date" name="date" value="${new Date().toISOString().split('T')[0]}"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Content *</label><textarea name="content" rows="5" required placeholder="Announcement content..."></textarea></div>
                    <button type="submit" class="btn btn-primary">Publish →</button>
                    <a href="/admin/announcements" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async announcementsCreate(req, res) {
        const body = await parseBody(req);
        redirect(res, '/admin/announcements', await Announcement.create(body), 'created');
    }

    async announcementsEdit(req, res, id) {
        const item = await Announcement.getById(id);
        if (!item) { res.writeHead(302,{Location:'/admin/announcements'}); return res.end(); }

        const html = NAV_HTML('announcements', adminPreferences(sitePreferences(req))) +
            topbar(`Edit Announcement #${escapeHtml(item.id)}`, req.session) + `
            <div class="form-card">
                <h2>✏️ Edit Announcement</h2>
                <form method="POST" action="/admin/announcements/${escapeHtml(item.id)}/edit">
                    <div class="form-group" style="margin-bottom:16px;"><label>Title</label><input name="title" value="${escapeHtml(item.title||'')}" required></div>
                    <div class="form-row">
                        <div class="form-group"><label>Author</label><input name="author" value="${escapeHtml(item.author||'')}"></div>
                        <div class="form-group"><label>Category</label><input name="category" value="${escapeHtml(item.category||'')}"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Priority</label><input name="priority" value="${escapeHtml(item.priority||'Normal')}"></div>
                        <div class="form-group"><label>Date</label><input type="date" name="date" value="${escapeHtml(item.date||'')}"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Content</label><textarea name="content" rows="5">${escapeHtml(item.content||'')}</textarea></div>
                    <button type="submit" class="btn btn-primary">Save →</button>
                    <a href="/admin/announcements" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async announcementsUpdate(req, res, id) {
        const body = await parseBody(req);
        redirect(res, '/admin/announcements', await Announcement.patch(id, body), 'updated');
    }

    async announcementsDelete(req, res, id) {
        redirect(res, '/admin/announcements', await Announcement.delete(id), 'deleted');
    }

    // ── Jobs ──────────────────────────────────────────────────────────────────
    async jobsList(req, res) {
        const jobs = await Job.getAll();
        const url  = req.url;
        let alert  = '';
        if (url.includes('deleted=true')) alert = '<div class="alert alert-success">✅ Job deleted.</div>';
        if (url.includes('created=true')) alert = '<div class="alert alert-success">✅ Job created.</div>';
        if (url.includes('updated=true')) alert = '<div class="alert alert-success">✅ Job updated.</div>';

        const rows = jobs.map(j => `
            <tr>
                <td><strong>#${escapeHtml(j.id)}</strong></td>
                <td>${escapeHtml(j.title||j.job_title||'—')}</td>
                <td>${escapeHtml(j.company||j.company_name||'—')}</td>
                <td>${escapeHtml(j.location||'—')}</td>
                <td><span class="badge badge-${j.employment_type==='full-time'?'active':'student'}">${escapeHtml(j.type||j.job_type||'—')}</span></td>
                <td>${escapeHtml(j.deadline||j.application_deadline||'—')}</td>
                <td style="display:flex;gap:6px;">
                    <a href="/admin/jobs/${escapeHtml(j.id)}/edit" class="btn btn-warning btn-sm">✏️</a>
                    <form action="/admin/jobs/${escapeHtml(j.id)}/delete" method="POST" style="display:inline;" onsubmit="return confirm('Delete this job?')">
                        <button class="btn btn-danger btn-sm">🗑️</button>
                    </form>
                </td>
            </tr>`).join('');

        const html = NAV_HTML('jobs', adminPreferences(sitePreferences(req))) +
            topbar('Job Postings', req.session, `<a href="/admin/jobs/new" class="btn btn-primary">+ New Job</a>`) + `
            ${errorAlert(req) || alert}
            <div class="admin-table-wrap">
                <div class="table-header"><h2>All Jobs (${jobs.length})</h2></div>
                <table><thead><tr><th>ID</th><th>Title</th><th>Company</th><th>Location</th><th>Type</th><th>Deadline</th><th>Actions</th></tr></thead>
                <tbody>${rows}</tbody></table>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    jobsNew(req, res) {
        const html = NAV_HTML('jobs', adminPreferences(sitePreferences(req))) +
            topbar('New Job Posting', req.session) + `
            <div class="form-card">
                <h2>➕ New Job Posting</h2>
                <form method="POST" action="/admin/jobs/new">
                    <div class="form-row">
                        <div class="form-group"><label>Job Title *</label><input name="title" required placeholder="Software Engineer"></div>
                        <div class="form-group"><label>Company *</label><input name="company" required placeholder="ACME Corp"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Location</label><input name="location" required placeholder="Istanbul / Remote"></div>
                        <div class="form-group"><label>Type</label>
                            <select name="type"><option value="full-time">Full-time</option><option value="part-time">Part-time</option><option value="internship">Internship</option><option value="contract">Contract</option></select>
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Deadline</label><input type="date" name="deadline"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Description</label><textarea name="description" rows="4" required placeholder="Job description..."></textarea></div>
                    <button type="submit" class="btn btn-primary">Post Job →</button>
                    <a href="/admin/jobs" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async jobsCreate(req, res) {
        const body = await parseBody(req);
        redirect(res, '/admin/jobs', await Job.create(jobFields(body)), 'created');
    }

    async jobsEdit(req, res, id) {
        const job = await Job.getById(id);
        if (!job) { res.writeHead(302,{Location:'/admin/jobs'}); return res.end(); }

        const html = NAV_HTML('jobs', adminPreferences(sitePreferences(req))) +
            topbar(`Edit Job #${escapeHtml(job.id)}`, req.session) + `
            <div class="form-card">
                <h2>✏️ Edit Job</h2>
                <form method="POST" action="/admin/jobs/${escapeHtml(job.id)}/edit">
                    <div class="form-row">
                        <div class="form-group"><label>Title</label><input name="title" value="${escapeHtml(job.title||job.job_title||'')}"></div>
                        <div class="form-group"><label>Company</label><input name="company" value="${escapeHtml(job.company||job.company_name||'')}"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Location</label><input name="location" value="${escapeHtml(job.location||'')}"></div>
                        <div class="form-group"><label>Type</label><input name="type" value="${escapeHtml(job.employment_type||'')}"></div>
                    </div>
                    <div class="form-row">
                        <div class="form-group"><label>Deadline</label><input type="date" name="deadline" value="${escapeHtml(job.deadline||job.application_deadline||'')}"></div>
                    </div>
                    <div class="form-group" style="margin-bottom:20px;"><label>Description</label><textarea name="description" rows="4" required>${escapeHtml(job.description||'')}</textarea></div>
                    <button type="submit" class="btn btn-primary">Save →</button>
                    <a href="/admin/jobs" class="btn" style="background:#f4f5f7;color:#333;margin-left:8px;">Cancel</a>
                </form>
            </div></div>` + NAV_CLOSE;
        sendPage(req, res, html);
    }

    async jobsUpdate(req, res, id) {
        const body = await parseBody(req);
        redirect(res, '/admin/jobs', await Job.patch(id, jobFields(body)), 'updated');
    }

    async jobsDelete(req, res, id) {
        redirect(res, '/admin/jobs', await Job.delete(id), 'deleted');
    }
}

const adminController = new AdminController();
module.exports = adminController;
