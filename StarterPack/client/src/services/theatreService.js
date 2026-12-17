import api from './api';

export const theatreService = {
  getTheatres: async (params = {}) => {
    const { data } = await api.get('/theatres', { params });
    return data;
  },

  getTheatreById: async (id) => {
    const { data } = await api.get(`/theatres/${id}`);
    return data;
  },

  createTheatre: async (payload) => {
    const { data } = await api.post('/theatres', payload);
    return data;
  },

  updateTheatre: async (id, payload) => {
    const { data } = await api.put(`/theatres/${id}`, payload);
    return data;
  },

  deleteTheatre: async (id) => {
    const { data } = await api.delete(`/theatres/${id}`);
    return data;
  },

  getDashboard: async (params = {}) => {
    const { data } = await api.get('/theatres/dashboard', { params });
    return data;
  },

  addShows: async (payload) => {
    const { data } = await api.post('/theatres/dashboard/shows', payload);
    return data;
  },

  editShowTime: async (payload) => {
    const { data } = await api.put('/theatres/dashboard/shows/edit-time', payload);
    return data;
  },

  replaceShowMovie: async (payload) => {
    const { data } = await api.put('/theatres/dashboard/shows/replace-movie', payload);
    return data;
  },

  cancelShow: async (payload) => {
    const { data } = await api.post('/theatres/dashboard/shows/cancel', payload);
    return data;
  },

  hideShow: async (payload) => {
    const { data } = await api.post('/theatres/dashboard/shows/hide', payload);
    return data;
  },

  deleteShow: async (id) => {
    const { data } = await api.delete(`/theatres/dashboard/shows/${id}`);
    return data;
  },

  removeShow: async (payload) => {
    const { data } = await api.post('/theatres/dashboard/remove-show', payload);
    return data;
  }
};
