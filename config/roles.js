const roles = {
    student: { label: 'Student', path: '/', title: 'Home' },
    alumni: { label: 'Alumni', path: '/alumni-hub', title: 'Alumni Hub', summary: 'Reconnect with the university community and explore your next career move.', links: [['/users', 'Explore the member directory'], ['/career', 'Track your career'], ['/mentorship', 'Networking and mentorship'], ['/jobs', 'Explore career opportunities']] },
    staff: { label: 'University Staff', path: '/staff', title: 'University Staff Hub', summary: 'Keep up with campus news and connect with students and graduates.', links: [['/announcements', 'Read university announcements'], ['/users', 'Browse the member directory']] },
    admin: { label: 'Administrator', path: '/admin', title: 'Admin Panel', links: [] }
};

function workspace(role) {
    const key = Object.hasOwn(roles, role) ? role : 'alumni';
    return { role: key, ...roles[key] };
}

module.exports = { workspace };
