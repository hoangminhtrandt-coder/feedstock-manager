// Jest test setup for FeedStock Manager
jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => {
    const hex = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
    return `${hex()}${hex()}-${hex()}-4${hex().slice(1)}-a${hex().slice(1)}-${hex()}${hex()}${hex()}`;
  }),
}));
