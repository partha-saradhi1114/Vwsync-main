import axios from 'axios';

export const validateCoordinates = (latitude, longitude) => {
  const lat = parseFloat(latitude);
  const lng = parseFloat(longitude);
  if (isNaN(lat) || isNaN(lng)) return false;
  if (lat < -90 || lat > 90) return false;
  if (lng < -180 || lng > 180) return false;
  return true;
};

export const reverseGeocode = async (latitude, longitude) => {
  if (!validateCoordinates(latitude, longitude)) return 'Unknown Location';

  // Prefer LocationIQ when configured (avoids public Nominatim 1 req/sec throttling on punch-in bursts)
  const locationIqKey = process.env.LOCATIONIQ_API_KEY?.trim();
  if (locationIqKey) {
    try {
      const iqUrl = `https://us1.locationiq.com/v1/reverse?key=${encodeURIComponent(locationIqKey)}&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&format=json`;
      const iqRes = await axios.get(iqUrl, { timeout: 3500 });
      if (iqRes.data?.display_name) {
        return iqRes.data.display_name;
      }
    } catch (iqErr) {
      console.warn('LocationIQ reverse geocode fallback:', iqErr.message);
    }
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`;
    const response = await axios.get(url, {
      headers: { 'User-Agent': 'HRMS-App' },
      timeout: 3500,
    });

    if (response.data && response.data.display_name) {
      return response.data.display_name;
    }
    return 'Unknown Location';
  } catch (error) {
    console.error('Reverse geocode error:', error.message);
    return 'Unknown Location';
  }
};
