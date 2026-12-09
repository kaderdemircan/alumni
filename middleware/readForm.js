async function readForm(req) {
    let body = '';
    for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 32768) throw new Error('The submitted form is too large.');
    }
    return Object.fromEntries(new URLSearchParams(body));
}

module.exports = readForm;
