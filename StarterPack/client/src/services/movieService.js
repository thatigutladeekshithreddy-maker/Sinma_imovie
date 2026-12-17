import api from './api';

export const movieService = {
  getHomeMovies: async () => {
    const { data } = await api.get('/movies/home');
    return data;
  },

  getMovies: async (params = {}) => {
    const { data } = await api.get('/movies', { params });
    return data;
  },

  getMovieById: async (id) => {
    const { data } = await api.get(`/movies/${id}`);
    return data;
  },

  getRecommendations: async (limit = 12) => {
    const { data } = await api.get('/movies/recommendations', { params: { limit } });
    return data;
  },

  createMovie: async (payload) => {
    const { data } = await api.post('/movies', payload);
    return data;
  },

  updateMovie: async (id, payload) => {
    const { data } = await api.put(`/movies/${id}`, payload);
    return data;
  },

  deleteMovie: async (id) => {
    const { data } = await api.delete(`/movies/${id}`);
    return data;
  },

  uploadPoster: async (file) => {
    const formData = new FormData();
    formData.append('poster', file);
    const { data } = await api.post('/movies/upload-poster', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return data;
  },

  uploadVideo: async (file, onProgress) => {
    const formData = new FormData();
    formData.append('video', file);
    const { data } = await api.post('/movies/upload-video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      }
    });
    return data;
  }
};
