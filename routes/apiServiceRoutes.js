/**
 * API Service Routes
 *
 * Exposes /api/services/* endpoints for outbound external services.
 */

const ApiServiceController = require('../controllers/apiServiceController');

async function handleApiServiceRoutes(req, res) {
    const url = req.url.split('?')[0];
    const method = req.method;

    if (url === '/api/services/status' && method === 'GET') {
        ApiServiceController.getStatus(req, res);
        return true;
    }

    if (url === '/api/services/location-weather' && method === 'GET') {
        await ApiServiceController.lookupLocationWeather(req, res);
        return true;
    }

    return false;
}

module.exports = handleApiServiceRoutes;
