const escapeHtml = require('./escapeHtml');
const { eventTypes } = require('../models/eventModel');

const messages = {
    saved: 'Changes saved.', registered: 'Your spot is reserved.', cancelled: 'Your reservation was cancelled.',
    full: 'This event is full.', closed: 'RSVP is closed because this event has started.',
    unchanged: 'No changes were made.', missing: 'Event not found.', invalid: 'Choose a valid action.',
    capacity: 'Capacity cannot be lower than the current number of reservations.'
};
const errors = new Set(['full', 'closed', 'missing', 'invalid', 'capacity']);

function notice(result, invalid) {
    const message = invalid || (Object.hasOwn(messages, result) ? messages[result] : '');
    return message ? `<p class="${invalid || errors.has(result) ? 'alumni-error' : ''}" role="${invalid || errors.has(result) ? 'alert' : 'status'}">${escapeHtml(message)}</p>` : '';
}

const formatDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
const typeOf = event => Object.hasOwn(eventTypes, event.event_type) ? eventTypes[event.event_type] : event.event_type || 'Event';

const demoEvents = [
    { days: 7, event_type: 'networking', title: 'Alumni Coffee & Connections', location: 'Istanbul',
        description: 'Meet alumni from different departments and trade ideas about life after graduation.' },
    { days: 14, event_type: 'career', title: 'CV & Interview Workshop', location: 'Online',
        description: 'Get practical feedback on your CV and practice answering common interview questions.' },
    { days: 21, event_type: 'reunion', title: 'Alumni Campus Reunion', location: 'Istanbul',
        description: 'Reconnect with classmates, tour the campus, and catch up over an evening reception.' }
];

function demoEventCards(now) {
    return demoEvents.map(event => {
        const date = new Date(now);
        date.setUTCDate(date.getUTCDate() + event.days);
        date.setUTCHours(15, 0, 0, 0);
        return `<section class="alumni-card event-card">
            <h3>${escapeHtml(event.title)}</h3>
            <p><strong>${escapeHtml(typeOf(event))}</strong> · ${formatDate.format(date)} Istanbul<br>${escapeHtml(event.location)}</p>
            <p class="event-description">${escapeHtml(event.description)}</p>
        </section>`;
    }).join('');
}

function summary(event) {
    return `<p><strong>${escapeHtml(typeOf(event))}</strong> · ${formatDate.format(new Date(event.event_date))} Istanbul<br>
    ${escapeHtml(event.location)} · ${event.reserved}${event.capacity === null ? '' : ' / ' + event.capacity} reserved</p>`;
}

function card(event, canRsvp, guest) {
    const upcoming = Date.parse(event.event_date) > Date.now();
    const full = event.capacity !== null && event.reserved >= event.capacity;
    let status = '';
    if (event.my_checkin) status = 'Attended';
    else if (event.my_rsvp === 'cancelled') status = 'Cancelled';
    else if (event.my_rsvp === 'attending') status = upcoming ? 'Reserved' : 'Not checked in';
    let controls = '';
    if (upcoming && canRsvp) {
        const action = event.my_rsvp === 'attending' ? 'cancel' : 'register';
        controls = action === 'register' && full ? '<p><strong>Event full</strong></p>' : `
            <form method="post" action="/events/${event.id}/rsvp">
                <button class="alumni-action" type="submit" name="action" value="${action}">${action === 'cancel' ? 'Cancel RSVP' : 'Reserve a Spot'}</button>
            </form>`;
    } else if (upcoming && guest) controls = '<a class="alumni-action" href="/login">Sign In to RSVP</a>';
    return `<section class="alumni-card event-card">
        <h3>${escapeHtml(event.title)}</h3>${summary(event)}
        ${event.description ? `<p class="event-description">${escapeHtml(event.description)}</p>` : ''}
        <p class="event-weather" style="font-size:13px;color:#555;">
            <button type="button" class="alumni-action check-weather-btn" data-city="${escapeHtml(event.location)}" style="font-size:12px;padding:4px 10px;">Check Venue Weather</button>
            <span class="weather-output"></span>
        </p>
        ${status ? `<p><strong>${status}</strong></p>` : ''}
        ${controls}
    </section>`;
}

function memberEvents(events, session, result, history) {
    if (history) {
        const own = events.filter(event => event.my_rsvp || event.my_checkin).reverse();
        return `<p><a href="/events">Browse upcoming events</a></p>
            <div class="event-list">${own.map(event => card(event, false, false)).join('') || '<p>You have no event reservations yet.</p>'}</div>`;
    }
    const now = Date.now();
    const upcoming = events.filter(event => Date.parse(event.event_date) > now);
    const cards = upcoming.length
        ? upcoming.map(event => card(event, session.isLoggedIn && !session.pendingAlumni, !session.isLoggedIn)).join('')
        : demoEventCards(now);
    return `${notice(result)}
        <p>Meet other alumni, attend career events, and reserve a spot.</p>
        ${session.isLoggedIn ? '<p><a href="/events/history">My Event History</a></p>' : ''}
        ${session.pendingAlumni ? '<p>You can reserve a spot after your alumni account is approved.</p>' : ''}
        ${upcoming.length ? '' : '<p>Demo events · Reservations unavailable</p>'}
        <div class="event-list">${cards}</div>
        <script>
        document.addEventListener('click', async function (e) {
            const btn = e.target.closest('.check-weather-btn');
            if (!btn) return;
            const output = btn.parentElement.querySelector('.weather-output');
            btn.disabled = true;
            output.textContent = ' Loading...';
            try {
                const res = await fetch('/api/services/location-weather?city=' + encodeURIComponent(btn.dataset.city));
                const data = await res.json();
                output.textContent = data.ok
                    ? ' ' + data.weather.icon + ' ' + data.weather.temperatureC + '°C, ' + data.weather.description + ' (' + data.location.lat + ', ' + data.location.lon + ')'
                    : ' ' + (data.error || 'Unavailable');
            } catch (_) {
                output.textContent = ' Weather service unavailable';
            } finally {
                btn.disabled = false;
            }
        });
        </script>`;
}

function adminEvents(events, result) {
    return `${notice(result)}<div class="event-list">${[...events].reverse().map(event => `
        <section class="form-card">
            <h2>${escapeHtml(event.title)}</h2>
            ${summary(event)}
            <p>${event.checked_in} checked in</p>
            <a class="btn btn-primary" href="/admin/events/${event.id}">Manage Event and RSVP</a>
        </section>`).join('') || '<p>No events yet.</p>'}</div>`;
}

function eventForm(event = {}) {
    const date = event.event_date ? new Date(Date.parse(event.event_date) + 10800000).toISOString().slice(0, 16) : '';
    const field = (name, label, attributes, value = event[name]) => `<div class="form-group">
        <label for="event-${name}">${label}</label><input id="event-${name}" name="${name}" value="${escapeHtml(value)}" ${attributes}></div>`;
    return `<form class="form-card" method="post" action="/admin/events${event.id ? '/' + event.id : ''}">
        <div class="form-row">
            ${field('title', 'Title', 'required maxlength="255"')}
            <div class="form-group"><label for="event-type">Event Type</label><select id="event-type" name="event_type">
                ${Object.entries(eventTypes).map(([value, label]) => `<option value="${value}"${event.event_type === value ? ' selected' : ''}>${label}</option>`).join('')}
            </select></div>
            ${field('location', 'Location', 'required maxlength="255"')}
            ${field('event_date', 'Date and Time (Istanbul)', 'type="datetime-local" required', date)}
            ${field('capacity', 'Capacity (blank for unlimited)', 'type="number" min="1" max="1000000"')}
            <div class="form-group"><label for="event-description">Description</label>
                <textarea id="event-description" name="description" rows="4" maxlength="5000">${escapeHtml(event.description)}</textarea></div>
        </div>
        <button class="btn btn-primary" type="submit">${event.id ? 'Save Changes' : 'Create Event'}</button>
    </form>`;
}

function eventRoster(event, people) {
    const started = Date.parse(event.event_date) <= Date.now();
    return `<section class="form-card"><h2>RSVP and Attendance</h2>
         <p>${event.reserved} reserved · ${event.checked_in} checked in</p>
         <div class="admin-table-wrap"><table><thead><tr><th scope="col">Member</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
         <tbody>${people.map(person => `<tr>
             <td>${escapeHtml(person.name)} ${escapeHtml(person.surname)}</td>
             <td>${person.checked_in_at ? 'Attended' : person.rsvp_status === 'attending' ? (started ? 'Not checked in' : 'Reserved') : 'Cancelled'}</td>
             <td>${person.rsvp_status === 'attending' ? `<form method="post" action="/admin/events/${event.id}/attendees/${person.user_id}">
                 ${person.checked_in_at ? '<button class="btn btn-warning" name="action" value="undo">Undo Check-In</button>'
                    : `${started ? '<button class="btn btn-success" name="action" value="check-in">Check In</button>' : ''}
                    <button class="btn btn-danger" name="action" value="cancel">Cancel RSVP</button>`}
             </form>` : '—'}</td>
         </tr>`).join('') || '<tr><td colspan="3">No reservations yet.</td></tr>'}</tbody></table></div>
    </section>`;
}

module.exports = { notice, memberEvents, adminEvents, eventForm, eventRoster };
