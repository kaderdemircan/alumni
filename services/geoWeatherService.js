/**
 * Outbound Location & Weather Service (OpenStreetMap Nominatim + Open-Meteo)
 *
 * Zero-key external REST integrations for resolving alumni cities and event locations
 * to geographic coordinates and fetching live weather conditions.
 */

const WMO_WEATHER_CODES = {
    0: { description: 'Clear sky', icon: '☀️' },
    1: { description: 'Mainly clear', icon: '🌤️' },
    2: { description: 'Partly cloudy', icon: '⛅' },
    3: { description: 'Overcast', icon: '☁️' },
    45: { description: 'Fog', icon: '🌫️' },
    48: { description: 'Depositing rime fog', icon: '🌫️' },
    51: { description: 'Light drizzle', icon: '🌦️' },
    53: { description: 'Moderate drizzle', icon: '🌦️' },
    55: { description: 'Dense drizzle', icon: '🌧️' },
    61: { description: 'Slight rain', icon: '🌦️' },
    63: { description: 'Moderate rain', icon: '🌧️' },
    65: { description: 'Heavy rain', icon: '🌧️' },
    71: { description: 'Slight snow', icon: '🌨️' },
    73: { description: 'Moderate snow', icon: '❄️' },
    75: { description: 'Heavy snow', icon: '❄️' },
    80: { description: 'Rain showers', icon: '🌦️' },
    81: { description: 'Moderate showers', icon: '🌧️' },
    82: { description: 'Violent showers', icon: '⛈️' },
    95: { description: 'Thunderstorm', icon: '⛈️' },
    96: { description: 'Thunderstorm with hail', icon: '⛈️' },
    99: { description: 'Thunderstorm with heavy hail', icon: '⛈️' }
};

function describeWeatherCode(code) {
    return WMO_WEATHER_CODES[code] || { description: 'Unknown conditions', icon: '🌡️' };
}

class GeoWeatherService {
    constructor() {
        this.geoCache = new Map();
        this.weatherCache = new Map();
        this.geoTtlMs = 15 * 60 * 1000;
        this.weatherTtlMs = 10 * 60 * 1000;
    }

    getStatus() {
        return {
            service: 'OpenStreetMap Nominatim + Open-Meteo',
            requiresApiKey: false,
            geoCacheEntries: this.geoCache.size,
            weatherCacheEntries: this.weatherCache.size
        };
    }

    _getCached(cache, key, ttlMs) {
        const entry = cache.get(key);
        if (!entry) return null;
        if (Date.now() - entry.timestamp > ttlMs) {
            cache.delete(key);
            return null;
        }
        return entry.value;
    }

    async geocodeCity(query) {
        const cleaned = String(query || '').trim();
        if (!cleaned || cleaned.length > 150) {
            throw new Error('Provide a valid city or location name (1–150 characters).');
        }

        const cacheKey = cleaned.toLowerCase();
        const cached = this._getCached(this.geoCache, cacheKey, this.geoTtlMs);
        if (cached) return { ...cached, cached: true };

        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cleaned)}`;
        const userAgent = process.env.GEO_USER_AGENT || 'AlumniTrackingSystem/1.0 (contact@alumni.example.com)';
        const response = await fetch(url, {
            headers: {
                'User-Agent': userAgent,
                'Accept': 'application/json'
            },
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            throw new Error(`Nominatim geocoding failed with HTTP ${response.status}`);
        }

        const results = await response.json();
        if (!Array.isArray(results) || results.length === 0) {
            return null;
        }

        const top = results[0];
        const value = {
            name: top.display_name,
            lat: Number(Number(top.lat).toFixed(4)),
            lon: Number(Number(top.lon).toFixed(4)),
            type: top.type || 'place'
        };
        this.geoCache.set(cacheKey, { timestamp: Date.now(), value });
        return { ...value, cached: false };
    }

    async fetchWeather(lat, lon) {
        const key = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
        const cached = this._getCached(this.weatherCache, key, this.weatherTtlMs);
        if (cached) return { ...cached, cached: true };

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current_weather=true`;
        const response = await fetch(url, {
            headers: { 'Accept': 'application/json' },
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            throw new Error(`Open-Meteo weather lookup failed with HTTP ${response.status}`);
        }

        const data = await response.json();
        const cw = data?.current_weather;
        if (!cw) {
            throw new Error('Open-Meteo returned no current weather data');
        }

        const meta = describeWeatherCode(cw.weathercode);
        const value = {
            temperatureC: cw.temperature,
            windspeedKmh: cw.windspeed,
            windDirection: cw.winddirection,
            weatherCode: cw.weathercode,
            description: meta.description,
            icon: meta.icon,
            observedAt: cw.time
        };
        this.weatherCache.set(key, { timestamp: Date.now(), value });
        return { ...value, cached: false };
    }

    /**
     * Resolve a city or location name to coordinates and current weather.
     * @param {string} city
     */
    async lookupCityWeather(city) {
        const cleaned = String(city || '').trim();
        if (!cleaned) {
            return { ok: false, error: 'Location query is required.' };
        }

        try {
            const location = await this.geocodeCity(cleaned);
            if (!location) {
                return { ok: false, query: cleaned, error: `No location match found for "${cleaned}".` };
            }

            const weather = await this.fetchWeather(location.lat, location.lon);
            return {
                ok: true,
                query: cleaned,
                location: {
                    name: location.name,
                    lat: location.lat,
                    lon: location.lon,
                    type: location.type
                },
                weather: {
                    temperatureC: weather.temperatureC,
                    windspeedKmh: weather.windspeedKmh,
                    windDirection: weather.windDirection,
                    weatherCode: weather.weatherCode,
                    description: weather.description,
                    icon: weather.icon,
                    observedAt: weather.observedAt
                },
                cached: Boolean(location.cached && weather.cached),
                fetchedAt: new Date().toISOString()
            };
        } catch (error) {
            return {
                ok: false,
                query: cleaned,
                error: error.message || 'External location/weather service is unavailable.'
            };
        }
    }
}

module.exports = new GeoWeatherService();
module.exports.GeoWeatherService = GeoWeatherService;
