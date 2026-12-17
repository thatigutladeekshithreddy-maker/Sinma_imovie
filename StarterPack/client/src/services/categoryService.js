import api from './api';

export const categoryService = {
  getCategories: async (params = {}) => {
    const { data } = await api.get('/categories', { params });
    return data;
  },

  createCategory: async (payload) => {
    const { data } = await api.post('/categories', payload);
    return data;
  },

  updateCategory: async (id, payload) => {
    const { data } = await api.put(`/categories/${id}`, payload);
    return data;
  },

  deleteCategory: async (id) => {
    const { data } = await api.delete(`/categories/${id}`);
    return data;
  }
};
