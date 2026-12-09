/**
 * ApiServiceController
 *
 * Exposes health/status and outbound external service lookups
 * (Mailtrap.io status + OpenStreetMap Nominatim / Open-Meteo location weather).
 */

const { mailService, geoWeatherService } = require('../services');

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
}

class ApiServiceController {
    getStatus(req, res) {
        sendJson(res, 200, {
            outboundServices: {
                mailtrap: mailService.getConfigStatus(),
                geoWeather: geoWeatherService.getStatus()
            }
        });
    }

    async lookupLocationWeather(req, res) {
        const url = new URL(req.url, 'http://localhost');
        const city = (url.searchParams.get('city') || '').trim();
        if (!city) {
            return sendJson(res, 400, { ok: false, error: 'Query parameter "city" is required.' });
        }

        const result = await geoWeatherService.lookupCityWeather(city);
        if (!result.ok) {
            return sendJson(res, 502, result);
        }
        sendJson(res, 200, result);
    }
}

module.exports = new ApiServiceController();
module.exports.ApiServiceController = ApiServiceController;
