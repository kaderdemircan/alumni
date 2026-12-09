const escapeHtml = require('./escapeHtml');
const { degrees, safeLink } = require('../models/alumniProfile');

function renderProfile(info, editable) {
    const fields = (entries) => `<dl class="alumni-fields">${entries.map(([label, value]) =>
        `<div><dt>${label}</dt><dd>${escapeHtml(value || 'Not provided')}</dd></div>`).join('')}</dl>`;
    const list = (values, chips = false) => values?.length
        ? `<ul class="${chips ? 'alumni-chips' : 'alumni-history'}">${values.map(value => `<li>${escapeHtml(value)}</li>`).join('')}</ul>`
        : '<p>Not provided</p>';
    const links = [['LinkedIn', info.linkedin], ['Portfolio', info.portfolio]]
        .map(([label, url]) => [label, safeLink(url)])
        .filter(([, url]) => url)
        .map(([label, url]) => `<li><a href="${escapeHtml(url)}" rel="noopener noreferrer">${label}</a></li>`).join('');
    return `<section class="alumni-profile" aria-labelledby="alumni-profile-heading">
        <div class="alumni-profile-title">
            <h2 id="alumni-profile-heading">Alumni Profile</h2>
            ${editable ? '<a class="alumni-action" href="/profile/edit">Edit Alumni Profile</a>' : ''}
        </div>
        <div class="alumni-profile-grid">
            <section class="alumni-card"><h3>Education</h3>${fields([
                ['University', info.university], ['Faculty', info.faculty], ['Department', info.department],
                ['Graduation Year', info.graduation_year], ['Degree', info.degree]
            ])}</section>
            <section class="alumni-card"><h3>Career</h3>${fields([
                ['Current Company', info.company], ['Current Position', info.position]
            ])}<h4>Previous Experience</h4>${list(info.previous)}</section>
            <section class="alumni-card"><h3>Skills and Specialties</h3>
                <h4>Skills</h4>${list(info.skills, true)}
                <h4>Areas of Expertise</h4>${list(info.specialties, true)}
            </section>
            <section class="alumni-card"><h3>Links</h3>${links ? `<ul class="alumni-chips">${links}</ul>` : '<p>Not provided</p>'}</section>
        </div>
    </section>`;
}

function renderProfileForm(info, error = '') {
    function field(label, name, options = '') {
        return `<label for="alumni-${name}">${label}<input id="alumni-${name}" name="${name}" value="${escapeHtml(info[name])}" ${options}></label>`;
    }
    function area(label, name, help, separator, maxlength) {
        const value = Array.isArray(info[name]) ? info[name].join(separator) : info[name];
        return `<label for="alumni-${name}">${label}<span>${help}</span>
            <textarea id="alumni-${name}" name="${name}" rows="3" maxlength="${maxlength}">${escapeHtml(value)}</textarea></label>`;
    }
    return `${error ? `<p role="alert" class="alumni-error">${escapeHtml(error)}</p>` : ''}
        <p>These details are visible to signed-in members who can access the directory.</p>
        <form class="alumni-form" method="post" action="/profile/edit">
            <fieldset class="alumni-card"><legend>Education</legend>
                ${field('University', 'university', 'maxlength="150"')}
                ${field('Faculty', 'faculty', 'maxlength="150"')}
                ${field('Department', 'department', 'maxlength="150"')}
                ${field('Graduation Year', 'graduation_year', `type="number" min="1900" max="${new Date().getUTCFullYear()}"`)}
                <label for="alumni-degree">Degree<select id="alumni-degree" name="degree">
                    <option value="">Select a degree</option>
                    ${degrees.map(degree => `<option${info.degree === degree ? ' selected' : ''}>${degree}</option>`).join('')}
                </select></label>
            </fieldset>
            <fieldset class="alumni-card"><legend>Career</legend>
                <p>When available, dated roles from Career Tracking determine the current company and position shown on your profile.</p>
                ${field('Current Company', 'company', 'maxlength="150"')}
                ${field('Current Position', 'position', 'maxlength="150"')}
                ${area('Previous Experience', 'previous', 'Enter one role per line, including company and dates.', '\n', 4000)}
            </fieldset>
            <fieldset class="alumni-card"><legend>Skills and Specialties</legend>
                ${area('Skills', 'skills', 'Separate skills with commas.', ', ', 1000)}
                ${area('Areas of Expertise', 'specialties', 'Separate areas with commas.', ', ', 1000)}
            </fieldset>
            <fieldset class="alumni-card"><legend>Links</legend>
                ${field('LinkedIn', 'linkedin', 'type="url" maxlength="500" placeholder="https://www.linkedin.com/in/your-name"')}
                ${field('Portfolio', 'portfolio', 'type="url" maxlength="500" placeholder="https://example.com"')}
            </fieldset>
            <div class="alumni-profile-title"><button class="alumni-action" type="submit">Save Profile</button><a href="/profile">Cancel</a></div>
        </form>`;
}

module.exports = { renderProfile, renderProfileForm };
