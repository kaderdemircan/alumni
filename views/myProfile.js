const escapeHtml = require('./escapeHtml');
const { renderProfile } = require('./alumniProfile');

const applicationLabels = {
    en: { title: 'Application Status', pending: 'Application awaiting approval', rejected: 'Application rejected', student: 'Student applicant', alumni: 'Alumni applicant' },
    tr: { title: 'Başvuru Durumu', pending: 'Onay bekliyor', rejected: 'Başvuru reddedildi', student: 'Öğrenci başvurusu', alumni: 'Mezun başvurusu' }
};

module.exports = function renderMyProfile(user, page, session, info, saved, language = 'en') {
    const initials = [user.name, user.surname]
        .map(part => Array.from(String(part || '').trim())[0] || '')
        .join('').toLocaleUpperCase();
    const shortcuts = session.applicationStatus ? [] : [[page.path, page.title]];
    if (info) {
        shortcuts.push(['/career', 'Career Tracking'], ['/mentorship', 'Networking & Mentorship']);
    }
    if (!session.applicationStatus) shortcuts.push(['/events/history', 'My Event History']);

    const details = [['Email', user.email], ['City', user.city], ['Birthday', user.birthday]];
    const labels = applicationLabels[language];
    const title = session.applicationStatus ? labels.title : 'My Profile';
    const membership = session.applicationStatus
        ? `<p class="profile-notice" role="status">${labels[session.applicationStatus]}</p>`
        : ['student', 'alumni'].includes(session.role)
            ? '<span class="profile-verified">Verified member</span>'
            : '';
    const label = session.applicationStatus ? labels[session.requestedRole] || page.label : page.label;

    return `<!doctype html>
<html lang="${language}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} | Alumni Network</title>
    <link rel="stylesheet" href="/nav.css">
    <link rel="stylesheet" href="/profile.css">
</head>
<body class="profile-page">
    <!-- SITE_NAVIGATION -->
    <main class="profile-layout">
        <header class="profile-hero">
            <div class="profile-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
            <div class="profile-identity">
                <h1>${title}</h1>
                <p class="profile-name">${escapeHtml(session.name)}</p>
                <div class="profile-membership"><span>${escapeHtml(label)}</span>${membership}</div>
            </div>
            ${info ? '<a class="profile-edit" href="/profile/edit">Edit profile <span aria-hidden="true">↗</span></a>' : ''}
        </header>
        ${info && saved ? '<p class="profile-notice profile-saved" role="status">Alumni profile saved.</p>' : ''}
        <div class="${shortcuts.length ? 'profile-columns' : 'profile-columns profile-columns--single'}">
            ${shortcuts.length ? `<aside class="profile-sidebar">
                <nav class="profile-panel profile-shortcuts" aria-labelledby="profile-shortcuts">
                    <h2 id="profile-shortcuts">Quick links</h2>
                    <ul>${shortcuts.map(([url, label]) =>
                        `<li><a href="${url}">${escapeHtml(label)}<span aria-hidden="true">↗</span></a></li>`).join('')}</ul>
                </nav>
            </aside>` : ''}
            <div class="profile-content">
                <section class="profile-panel profile-details" aria-labelledby="profile-details">
                    <h2 id="profile-details">Personal information</h2>
                    <dl>${details.map(([label, value]) =>
                        `<div><dt>${label}</dt><dd>${escapeHtml(value || 'Not provided')}</dd></div>`).join('')}</dl>
                </section>
                ${info ? renderProfile(info, false) : ''}
            </div>
        </div>
    </main>
</body>
</html>`;
};
