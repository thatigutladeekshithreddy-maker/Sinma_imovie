import api from './api';

export const bookingService = {
  getOccupiedSeats: async (params) => {
    const { data } = await api.get('/bookings/seats', { params });
    return data;
  },

  getShowDates: async (params) => {
    const { data } = await api.get('/bookings/show-dates', { params });
    return data;
  },

  getShowtimesAvailability: async (params) => {
    const { data } = await api.get('/bookings/availability', { params });
    return data;
  },

  getMyBookings: async () => {
    const { data } = await api.get('/bookings');
    return data;
  },

  createBooking: async (payload) => {
    const { data } = await api.post('/bookings', payload);
    return data;
  },

  cancelBooking: async (id) => {
    const { data } = await api.put(`/bookings/${id}/cancel`);
    return data;
  },

  respondToScheduleNotice: async (id, action) => {
    const { data } = await api.put(`/bookings/${id}/schedule-response`, { action });
    return data;
  },

  getAllBookings: async () => {
    const { data } = await api.get('/bookings/admin/all');
    return data;
  }
};
