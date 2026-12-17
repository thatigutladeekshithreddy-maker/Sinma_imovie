import api from './api';

export const userService = {
  updateMyProfile: async (payload) => {
    const { data } = await api.put('/auth/me', payload);
    return data;
  },

  getAdminStats: async () => {
    const { data } = await api.get('/users/stats');
    return data;
  },

  getUsers: async (params = {}) => {
    const { data } = await api.get('/users', { params });
    return data;
  },

  updateUser: async (id, payload) => {
    const { data } = await api.put(`/users/${id}`, payload);
    return data;
  },

  deleteUser: async (id) => {
    const { data } = await api.delete(`/users/${id}`);
    return data;
  }
};
