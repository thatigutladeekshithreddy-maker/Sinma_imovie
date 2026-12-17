import api from './api';

export const reviewService = {
  getMovieReviews: async (movieId) => {
    const { data } = await api.get(`/reviews/movie/${movieId}`);
    return data;
  },

  getMyReviews: async () => {
    const { data } = await api.get('/reviews/my');
    return data;
  },

  getAdminReviews: async (params = {}) => {
    const { data } = await api.get('/reviews/admin/all', { params });
    return data;
  },

  upsertReview: async (payload) => {
    const { data } = await api.post('/reviews', payload);
    return data;
  },

  deleteReview: async (id) => {
    const { data } = await api.delete(`/reviews/${id}`);
    return data;
  }
};
