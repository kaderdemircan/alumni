const escapeHtml = require('./escapeHtml');
const { statuses, today } = require('../models/alumniCareer');

function statusOptions(current) {
    return Object.entries(statuses).map(([value, label]) => `<option value="${value}"${value === current ? ' selected' : ''}>${label}</option>`).join('');
}

function timeline(roles) {
    if (!roles.length) return '<p>No dated roles recorded.</p>';
    return `<ol class="alumni-history">${roles.map(role => `<li>
        <strong>${escapeHtml(role.position_title)}</strong> at ${escapeHtml(role.company_name)}
        <br>${escapeHtml(role.start_date)} – ${escapeHtml(role.is_current ? 'Present' : role.end_date || 'End date not reported')}
        ${role.industry ? ` · ${escapeHtml(role.industry)}` : ''}
    </li>`).join('')}</ol>`;
}

function career(user, roles, message, error) {
    return `<p>Employment status: <strong>${escapeHtml(statuses[user.employment_status] || (roles.some(role => role.is_current) ? 'Employed' : 'Not reported'))}</strong></p>
    ${notice(message, error)}
    <section class="alumni-card"><h2>Career Timeline</h2>${timeline(roles)}</section>
    <div class="alumni-form">
        <form class="alumni-card" method="post" action="/career">
            <h2>Record a Role</h2>
            <label>Role type<select name="action"><option value="current">New current role</option><option value="past">Previous role</option></select></label>
            <label>Company<input name="company" required maxlength="200"></label>
            <label>Position<input name="position" required maxlength="150"></label>
            <label>Industry<input name="industry" required maxlength="100"></label>
            <label>Start date<input name="start_date" type="date" max="${today()}" required></label>
            <label>End date (previous roles only)<input name="end_date" type="date" max="${today()}"></label>
            <p>Recording a new current role closes your previous current role on the new start date.</p>
            <button type="submit" class="alumni-action">Save Role</button>
        </form>
        <form class="alumni-card" method="post" action="/career">
            <h2>Update Employment Status</h2>
            <input type="hidden" name="action" value="status">
            <label>Status<select name="status">${statusOptions(user.employment_status)}</select></label>
            <label>Effective date<input name="effective" type="date" max="${today()}" value="${today()}" required></label>
            <button type="submit" class="alumni-action">Save Status</button>
        </form>
    </div>`;
}

function notice(message, error) {
    return message ? `<p role="${error ? 'alert' : 'status'}" class="${error ? 'alumni-error' : ''}">${escapeHtml(message)}</p>` : '';
}

function mentorship(data, message, error) {
    const { me, suggestions, requests } = data;
    const tags = (values) => escapeHtml((values || []).join(', '));
    const cards = suggestions.filter(member => member.preferences.mentor || (member.role === 'alumni' && me.role === 'alumni')).map(member => {
        const alreadyRequested = kind => requests.some(request => request.other.id === member.id && request.kind === kind &&
            request.status !== 'declined' && (kind === 'connection' || request.sender_id === me.id));
        function apply(kind, label) {
            if (alreadyRequested(kind)) return '';
            return `<form method="post" action="/mentorship" class="alumni-form-compact">
                <input type="hidden" name="action" value="send"><input type="hidden" name="recipient" value="${member.id}">
                <input type="hidden" name="kind" value="${kind}">
                ${kind === 'mentorship' ? '<label>What would you like help with?<textarea name="message" maxlength="500" rows="2" required></textarea></label>' : ''}
                <button class="alumni-action" type="submit">${label}</button>
            </form>`;
        }
        return `<article class="alumni-card"><h3><a href="/users/${member.id}">${escapeHtml(member.name)}</a></h3>
            ${member.preferences.mentor ? '<p>Available to mentor</p>' : ''}
            ${member.shared.length ? `<p><strong>Matching topics:</strong> ${tags(member.shared)}</p>` : ''}
            ${member.preferences.expertise?.length ? `<p>Expertise: ${tags(member.preferences.expertise)}</p>` : ''}
            ${me.role === 'alumni' && member.role === 'alumni' ? apply('connection', 'Connect') : ''}
            ${member.preferences.mentor ? apply('mentorship', 'Apply for Mentorship') : ''}
        </article>`;
    });
    const requestList = requests.map(request => `<li class="alumni-card">
        <strong>${request.kind === 'mentorship' ? 'Mentorship' : 'Connection'} ${request.recipient_id === me.id ? 'from' : 'to'}
        <a href="/users/${request.other.id}">${escapeHtml(request.other.name)}</a></strong> · ${escapeHtml(request.status)}
        ${request.message ? `<p>${escapeHtml(request.message)}</p>` : ''}
        ${request.status === 'pending' && request.recipient_id === me.id ? `<form method="post" action="/mentorship">
            <input type="hidden" name="action" value="respond"><input type="hidden" name="request" value="${request.id}">
            <button class="alumni-action" name="status" value="accepted">Accept</button>
            <button class="alumni-action" name="status" value="declined">Decline</button>
        </form>` : ''}
    </li>`).join('');
    return `${notice(message, error)}
    <form method="post" action="/mentorship" class="alumni-card alumni-form-compact">
        <h2>Matching Preferences</h2><input type="hidden" name="action" value="preferences">
        <label>Interests <input name="interests" maxlength="500" value="${tags(me.preferences.interests)}" placeholder="Data science, product design"></label>
        ${me.role === 'alumni' ? `<label>Expertise <input name="expertise" maxlength="500" value="${tags(me.preferences.expertise)}"></label>
          <label><input name="mentor" type="checkbox" value="yes"${me.preferences.mentor ? ' checked' : ''}> Available to mentor</label>` : ''}
        <p>Separate topics with commas. Shared topics move mentors higher in your results.</p>
        <button class="alumni-action" type="submit">Save Preferences</button>
    </form>
    <section class="alumni-profile"><h2>Suggested Members</h2>
        <div class="alumni-profile-grid">${cards.join('') || '<p>No matching members are available yet.</p>'}</div></section>
    <section class="alumni-profile"><h2>Requests and Connections</h2>
        <ul class="alumni-history">${requestList || '<li>No requests yet.</li>'}</ul></section>`;
}

function careerReport(members) {
    const placement = member => member.employment_status || (member.current ? 'employed' : '');
    const counts = Object.keys(statuses).map(key => [statuses[key], members.filter(member => placement(member) === key).length]);
    counts.push(['Not reported', members.filter(member => !placement(member)).length]);
    function groups(key) {
        const result = new Map();
        for (const member of members) {
            const label = member.current?.[key]?.trim();
            if (!label) continue;
            const normalized = label.toLowerCase();
            const count = result.get(normalized) || { label, count: 0 };
            count.count++;
            result.set(normalized, count);
        }
        return [...result.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
            .map(entry => `<li>${escapeHtml(entry.label)} · ${entry.count}</li>`).join('') || '<li>No current roles reported.</li>';
    }
    const seekers = members.filter(member => placement(member) === 'seeking');
    const history = members.filter(member => member.roles.length);
    return `<p>Placement counts include approved and existing alumni records. Company and industry counts use the latest current role per alumnus.</p>
    <div class="analytics-grid" style="margin:16px 0">
        <section class="form-card analytics-card"><h2>Job Placement</h2><ul class="alumni-history">${counts.map(([label, count]) => `<li>${label} · ${count}</li>`).join('')}</ul></section>
        <section class="form-card analytics-card"><h2>Current Industries</h2><ul class="alumni-history">${groups('industry')}</ul></section>
        <section class="form-card analytics-card"><h2>Current Companies</h2><ul class="alumni-history">${groups('company_name')}</ul></section>
    </div>
    <section class="form-card"><h2>Looking for Work (${seekers.length})</h2>
        <ul class="alumni-history">${seekers.map(member => `<li><a href="/users/${member.id}">${escapeHtml(member.name)} ${escapeHtml(member.surname)}</a></li>`).join('') || '<li>No alumni reported that they are looking for work.</li>'}</ul></section>
    <section class="form-card"><h2>Career Progression</h2>
        ${history.map(member => `<details><summary>${escapeHtml(member.name)} ${escapeHtml(member.surname)} · ${member.roles.length} recorded role(s)</summary>${timeline(member.roles)}</details>`).join('') || '<p>No career timelines have been recorded.</p>'}
    </section>`;
}

module.exports = { career, mentorship, careerReport };
