// Live updates over a long-lived HTTP stream (Server-Sent Events). Messages only
// say that something changed; each screen then reloads what it is allowed to see.
const clients = new Set();

const HEARTBEAT_MS = 25 * 1000;
const LIFETIME_MS = 10 * 60 * 1000; // reconnecting checks the sign-in again

const openStream = (req, res) => {
    res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
    });
    res.flushHeaders();
    res.write(': connected\n\n');

    const client = { res, userId: String(req.user._id), role: req.user.role };
    clients.add(client);
    const beat = setInterval(() => res.write(': beat\n\n'), HEARTBEAT_MS);
    const end = setTimeout(() => res.end(), LIFETIME_MS);

    res.on('close', () => {
        clearInterval(beat);
        clearTimeout(end);
        clients.delete(client);
    });
};

const send = (event, wants) => {
    for (const client of clients) {
        if (wants(client)) client.res.write(`event: ${event}\ndata: {}\n\n`);
    }
};

// A queue changed: tell admins, the doctor and the patients in it
const publishQueue = (doctorId, patientIds = []) => {
    const involved = new Set([String(doctorId), ...patientIds.map(String)]);
    send('queue', (c) => c.role === 'admin' || c.role === 'receptionist' || involved.has(c.userId));
};

const publishNotification = (userId) => send('notification', (c) => c.userId === String(userId));

module.exports = { openStream, publishQueue, publishNotification };
