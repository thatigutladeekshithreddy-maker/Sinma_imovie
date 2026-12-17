import api from './api';

export const walletService = {
  getWallet: async () => {
    const { data } = await api.get('/wallet');
    return data;
  },

  addMoney: async (amount) => {
    const { data } = await api.post('/wallet/add-money', { amount });
    return data;
  }
};
