import api from './api';

export const watchlistService = {
  getMyWatchlist: async (params = {}) => {
    const { data } = await api.get('/watchlist', { params });
    return data;
  },

  addToWatchlist: async (payload) => {
    const { data } = await api.post('/watchlist', payload);
    return data;
  },

  updateWatchlistItem: async (id, payload) => {
    const { data } = await api.put(`/watchlist/${id}`, payload);
    return data;
  },

  removeFromWatchlist: async (id) => {
    const { data } = await api.delete(`/watchlist/${id}`);
    return data;
  }
};
