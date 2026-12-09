const escapeHtml = require('./escapeHtml');
const { renderProfile } = require('./alumniProfile');

module.exports = function renderMyProfile(user, page, session, info, saved) {
    const initials = [user.name, user.surname]
        .map(part => Array.from(String(part || '').trim())[0] || '')
        .join('').toLocaleUpperCase();
    const shortcuts = session.pendingAlumni ? [] : [[page.path, page.title]];
    if (info && !session.pendingAlumni) {
        shortcuts.push(['/career', 'Career Tracking'], ['/mentorship', 'Networking & Mentorship']);
    }
    shortcuts.push(['/events/history', 'My Event History']);

    const details = [['Email', user.email], ['City', user.city], ['Birthday', user.birthday]];
    const membership = session.pendingAlumni
        ? '<p class="profile-notice">Your alumni registration is awaiting review.</p>'
        : user.role === 'alumni' && user.alumni_verification === 'approved'
            ? '<span class="profile-verified">Verified alumni</span>'
            : '';

    return `<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>My Profile | Alumni Network</title>
    <link rel="stylesheet" href="/nav.css">
    <link rel="stylesheet" href="/profile.css">
</head>
<body class="profile-page">
    <!-- SITE_NAVIGATION -->
    <main class="profile-layout">
        <header class="profile-hero">
            <div class="profile-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
            <div class="profile-identity">
                <h1>My Profile</h1>
                <p class="profile-name">${escapeHtml(session.name)}</p>
                <div class="profile-membership"><span>${escapeHtml(page.label)}</span>${membership}</div>
            </div>
            ${info ? '<a class="profile-edit" href="/profile/edit">Edit profile <span aria-hidden="true">↗</span></a>' : ''}
        </header>
        ${info && saved ? '<p class="profile-notice profile-saved" role="status">Alumni profile saved.</p>' : ''}
        <div class="profile-columns">
            <aside class="profile-sidebar">
                <nav class="profile-panel profile-shortcuts" aria-labelledby="profile-shortcuts">
                    <h2 id="profile-shortcuts">Quick links</h2>
                    <ul>${shortcuts.map(([url, label]) =>
                        `<li><a href="${url}">${escapeHtml(label)}<span aria-hidden="true">↗</span></a></li>`).join('')}</ul>
                </nav>
            </aside>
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
